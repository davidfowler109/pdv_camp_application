import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {mealNeedsProblems,mealNeedsCounts,aggregateRentalNeeds,type RentalMealNeeds} from '../lib/rental-meal-needs.ts';
import {writeRental,type RentalMeal} from '../lib/camp-rentals.ts';
import {issueInquiryForm,submitRentalInquiry,publicRentalInquiry,shareRentalQuote} from '../lib/rental-inquiries.ts';
const needs:RentalMealNeeds={food:'yes',diet:'yes',groups:[{food:'Peanut allergy',diet:'',portions:3},{food:'',diet:'Gluten-free',portions:5},{food:'Peanut allergy',diet:'Gluten-free + dairy-free',portions:2}]};
test('special preparation groups count overlapping allergies and diets once within the meal total',()=>{
 assert.deepEqual(mealNeedsProblems(needs,60,'needs'),[]);
 const c=mealNeedsCounts(60,needs);assert.equal(c.special,10);assert.equal(c.standard,50);assert.equal(c.review,false);
 assert.equal(c.groups.filter(g=>g.food).reduce((n,g)=>n+g.portions,0),5);
 assert.equal(c.groups.filter(g=>g.diet).reduce((n,g)=>n+g.portions,0),7);
 const aggregate=aggregateRentalNeeds([{day:'2027-03-10',meal:'lunch',portions:60,state:'confirmed',needs},{day:'2027-03-10',meal:'lunch',portions:60,state:'quoted',needs}]);
 assert.equal(aggregate.reduce((n,g)=>n+g.confirmed,0),60);assert.equal(aggregate.reduce((n,g)=>n+g.tentative,0),60);
 assert.equal(aggregate.find(g=>g.food&&g.diet)?.confirmed,2);
});
test('requirement validation rejects missing types, duplicate groups and excessive or fractional portions',()=>{
 assert.ok(mealNeedsProblems({...needs,groups:[{food:'',diet:'',portions:1}]},60,'needs').some(p=>p.code==='requiredField'));
 assert.ok(mealNeedsProblems({...needs,groups:[{food:'Peanut',diet:'',portions:61}]},60,'needs').some(p=>p.code==='specialWithinMeal'));
 assert.ok(mealNeedsProblems({...needs,groups:[{food:'Peanut',diet:'',portions:1.5}]},60,'needs').some(p=>p.code==='specialWithinMeal'));
 assert.ok(mealNeedsProblems({...needs,groups:[{food:'Peanut',diet:'',portions:1},{food:' peanut ',diet:'',portions:1}]},60,'needs').some(p=>p.code==='duplicatePreparation'));
 assert.ok(mealNeedsProblems({food:'yes',diet:'none',groups:[]},60,'needs').some(p=>p.code==='needsDetails'));
 assert.ok(mealNeedsProblems({food:'none',diet:'none',groups:[{food:'Peanut',diet:'',portions:1}]},60,'needs').some(p=>p.field==='needs.groups.0.food'));
 assert.ok(mealNeedsProblems({food:'',diet:'',groups:[]},60,'needs').some(p=>p.code==='requiredField'));
});
test('legacy and unknown answers remain unresolved instead of being counted as standard meals',()=>{
 assert.equal(mealNeedsCounts(60,null).standard,null);assert.equal(mealNeedsCounts(60).review,true);
 assert.equal(mealNeedsCounts(60,{food:'unknown',diet:'none',groups:[]}).standard,null);
 assert.equal(mealNeedsCounts(60,{food:'none',diet:'none',groups:[]}).standard,60);
});
test('inquiry, booking, receipt and shared quote retain structured meal needs without changing price',async()=>{
 const db=new PGlite(),secret='Fictional-meal-needs-signing-secret-'.repeat(2);
 const form=(values:Record<string,string|number>)=>{const f=new FormData();for(const [k,v]of Object.entries(values))f.set(k,String(v));return f;};
 try{
  for(const file of (await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
  const meal:RentalMeal={day:'2027-03-10',meal:'lunch',portions:60,unit_cents:200,notes:'INTERNAL KITCHEN NOTE',needs};
  const input=form({...issueInquiryForm(secret),organization:'Sample organization',address:'Fictional address',contact:'Sample organizer',phone:'DEMO',email:'sample@example.test',name:'Sample lunch',start:'2027-03-10T12:00',end:'2027-03-10T17:00',people:'60',overnight:'no',consent:'yes',meals:JSON.stringify([meal])});
  const inquiry=await db.transaction(tx=>submitRentalInquiry(tx,input,secret));assert.equal(inquiry.status,'saved');
  const saved=(await db.query<{needs:RentalMealNeeds}>('SELECT needs FROM rental_meal WHERE rental_id=$1',[inquiry.id])).rows[0];assert.deepEqual(saved.needs,needs);
  const original=(await db.query<{original_request:{meals:RentalMeal[]}}>('SELECT original_request FROM rental_inquiry WHERE rental_id=$1',[inquiry.id])).rows[0];assert.deepEqual(original.original_request.meals[0].needs,needs);
  const booking=(await db.query<{customer_id:string}>('SELECT customer_id FROM camp_rental WHERE id=$1',[inquiry.id])).rows[0];
  const change=async(operation:string,values:Record<string,string|number>)=>{const revision=(await db.query<{revision:number}>('SELECT revision FROM camp_rental WHERE id=$1',[inquiry.id])).rows[0].revision;return db.transaction(tx=>writeRental(tx,form({operation,id:inquiry.id!,revision,actor:'Fixture staff',reason:'Fixture review',...values})));};
  assert.equal((await change('save',{customer:booking.customer_id,name:'Sample lunch',start:'2027-03-10T12:00',end:'2027-03-10T17:00',people:60,days:1,rate:'0',turnover:0,meals:JSON.stringify([meal])})).status,'saved');
  assert.equal((await change('state',{state:'quoted',confirmChange:'yes'})).status,'saved');
  assert.equal((await change('payment',{request:randomUUID(),amount:'10',method:'cash',paidOn:'2026-01-01'})).status,'saved');
  const receipt=(await db.query<{snapshot:{agreement:{meals:RentalMeal[];total:number}}}>('SELECT snapshot FROM rental_payment WHERE rental_id=$1',[inquiry.id])).rows[0];assert.deepEqual(receipt.snapshot.agreement.meals[0].needs,needs);assert.equal(receipt.snapshot.agreement.total,12000);
  const revision=(await db.query<{revision:number}>('SELECT revision FROM camp_rental WHERE id=$1',[inquiry.id])).rows[0].revision;
  assert.equal((await db.transaction(tx=>shareRentalQuote(tx,inquiry.id!,revision,'Fixture staff'))).status,'saved');
  const quote=(await publicRentalInquiry(db,inquiry.path!.split('/').at(-1)!))!.quote!;assert.deepEqual(quote.meals[0].needs,needs);assert.ok(!JSON.stringify(quote).includes('INTERNAL KITCHEN NOTE'));
  const badMeal={...meal,needs:{...needs,groups:[{food:'Peanut',diet:'',portions:61}]}};
  const error=await change('save',{customer:booking.customer_id,name:'Sample lunch',start:'2027-03-10T12:00',end:'2027-03-10T17:00',people:60,days:1,rate:'0',turnover:0,meals:JSON.stringify([badMeal])});assert.equal(error.status,'invalid');assert.ok(error.issues?.some(p=>p.field.startsWith('meals.0.needs')));
  assert.deepEqual((await db.query<{needs:RentalMealNeeds}>('SELECT needs FROM rental_meal WHERE rental_id=$1',[inquiry.id])).rows[0].needs,needs);
 }finally{await db.close();}
});
