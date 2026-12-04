import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {panamaDate} from '../lib/registration.ts';
import {packagePricing} from '../lib/rental-pricing.ts';
import {parseDayPasses} from '../lib/rental-quote-adjustments.ts';
import {reconcileRentalMeals} from '../lib/rental-meal-editing.ts';
import {defaultRentalServices} from '../lib/rental-options.ts';
import {writeRental,rentalBookings,type RentalMeal,type RentalSnapshot} from '../lib/camp-rentals.ts';
import {kitchenActivities,kitchenRows} from '../lib/meal-plan.ts';
import {rentalQuoteEmail,rentalReceiptEmail,type ReceiptFinancials} from '../lib/rental-document-email.ts';
const form=(values:Record<string,string|number>,rooms:number[]=[])=>{const f=new FormData();for(const [key,value]of Object.entries(values))f.set(key,String(value));for(const room of rooms)f.append('room',String(room));return f;};
const needs={food:'yes' as const,diet:'none' as const,groups:[{food:'Fictional peanut allergy',diet:'',portions:2}]};
const today=panamaDate(),day=(offset:number)=>new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10);
async function fixture(active=false){
 const db=new PGlite();for(const file of(await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
 const id=randomUUID(),customer=randomUUID(),apply=(f:FormData)=>db.transaction(tx=>writeRental(tx,f));
 assert.equal((await apply(form({operation:'customer',id:customer,revision:0,actor:'Sample leader',name:'Fictional group',address:'Sample',contact:'Sample contact',phone:'DEMO',email:'sample@example.test'}))).status,'saved');
 const building=(await db.query<{id:number}>("INSERT INTO building(name) VALUES('Adjustment fixture') RETURNING id")).rows[0].id;
 const room=(await db.query<{id:number}>("INSERT INTO dorm(building_id,name,physical_beds) VALUES($1,'Sample cabin',80) RETURNING id",[building])).rows[0].id;
 const start=active?day(-1):'2027-05-10',end=active?day(1):'2027-05-12';
 const values={operation:'save',pricingMode:'package',id,revision:0,actor:'Sample leader',customer,name:'Sample rental',start:start+'T10:00',end:end+'T10:00',people:50,turnover:0,lodging:JSON.stringify({overnight:true,male:50,female:0,roomGroups:{[room]:'male'}}),serviceChoices:JSON.stringify(defaultRentalServices()),meals:'[]',discount:'0',discountReason:'',dayPasses:'[]'};
 const row=async()=>(await rentalBookings(db)).find(r=>r.id===id)!;
 const meals=async()=>(await db.query<RentalMeal>('SELECT day::text,meal,portions,unit_cents,notes,needs,charge_kind FROM rental_meal WHERE rental_id=$1 ORDER BY day,meal',[id])).rows;
 const save=async(extra:Record<string,string|number>={})=>apply(form({...values,revision:(await row())?.revision??0,reason:'Reviewed fictional change',...extra},[room]));
 const mutate=async(operation:string,extra:Record<string,string|number>={})=>apply(form({id,revision:(await row()).revision,actor:'Sample leader',reason:'Reviewed fictional change',operation,...extra}));
 const quote=async()=>(await db.query<{snapshot:RentalSnapshot}>('SELECT snapshot FROM rental_agreement WHERE rental_id=$1 ORDER BY revision DESC LIMIT 1',[id])).rows[0].snapshot;
 return {db,id,values,room,start,end,save,row,meals,mutate,quote};
}

test('flat discount is applied once after package, services, extra meals and separate $20 day passes',()=>{
 const pass={id:randomUUID(),addedOn:today,visitors:3},extra:RentalMeal={day:'2027-05-10',meal:'breakfast',portions:25,unit_cents:1,notes:'',charge_kind:'extra'};
 const input={people:50,start:'2027-05-10T10:00',end:'2027-05-12T10:00',overnight:true,services:{...defaultRentalServices(),bonfire:true},options:{privateGuests:0},meals:[extra],dayPasses:[pass],discount:10000,discountReason:'Approved group discount'};
 const p=packagePricing(input);assert.equal(p.gross_total,411000);assert.equal(p.total,401000);assert.equal(p.rate,3500);assert.equal(p.people,50);
 assert.equal(p.lines.find(l=>l.kind==='extraMeal')?.unit,1000);assert.equal(p.lines.find(l=>l.kind==='dayPass')?.total,6000);assert.equal(p.lines.find(l=>l.kind==='discount')?.total,-10000);
 assert.throws(()=>packagePricing({...input,discount:411001}));assert.throws(()=>packagePricing({...input,discount:-1}));assert.throws(()=>packagePricing({...input,discountReason:''}));
 assert.equal(packagePricing({...input,discount:411000}).total,0);
 assert.equal(parseDayPasses([{...pass,visitors:0}]),null);assert.equal(parseDayPasses([{...pass,addedOn:day(1)}]),null);assert.equal(parseDayPasses([pass,pass]),null);
 assert.throws(()=>packagePricing({...input,meals:[{...extra,portions:51}]}));
});

test('date/time reconciliation removes excluded included meals, preserves paid extras and needs, and keeps outside-range extras for correction',()=>{
 const initial=reconcileRentalMeals([],'2027-05-10T10:00','2027-05-12T10:00',50,true,needs);
 assert.equal(initial.length,6);
 const extra:RentalMeal={day:'2027-05-10',meal:'breakfast',portions:10,unit_cents:1000,notes:'Keep this request',needs,charge_kind:'extra'};
 const changed=reconcileRentalMeals([...initial,extra],'2027-05-10T14:00','2027-05-12T09:00',50,true);
 assert.equal(changed.filter(m=>m.charge_kind==='included').length,4);assert.ok(!changed.some(m=>m.day==='2027-05-10'&&m.meal==='lunch'));assert.ok(!changed.some(m=>m.day==='2027-05-12'&&m.meal==='breakfast'));
 assert.deepEqual(changed.find(m=>m.charge_kind==='extra'),extra);
 const narrower=reconcileRentalMeals(changed,'2027-05-11T10:00','2027-05-12T09:00',50,true);assert.ok(narrower.some(m=>m.charge_kind==='extra'&&m.day==='2027-05-10'));
 const includedAgain=reconcileRentalMeals(changed,'2027-05-10T09:00','2027-05-12T10:00',50,true);assert.equal(includedAgain.find(m=>m.day===extra.day&&m.meal==='breakfast')?.unit_cents,0);
});

test('server reschedules included meals and charges only explicit extras; deleting an extra removes its charge and kitchen portions',async()=>{
 const f=await fixture();try{
  assert.equal((await f.save()).status,'saved');assert.equal((await f.meals()).length,6);
  const extra:RentalMeal={day:f.start,meal:'breakfast',portions:10,unit_cents:1,notes:'Paid breakfast',needs,charge_kind:'extra'};
  assert.equal((await f.save({end:f.end+'T09:00',meals:JSON.stringify([...(await f.meals()),extra])})).status,'saved');
  const saved=await f.meals();assert.equal(saved.length,6);assert.ok(!saved.some(m=>m.day===f.end&&m.meal==='breakfast'));assert.equal(saved.find(m=>m.charge_kind==='extra')?.unit_cents,1000);
  assert.equal(Number((await f.row()).total_cents),385000);
  const kitchen=kitchenRows(await kitchenActivities(f.db)).filter(r=>r.id===f.id);assert.equal(kitchen.find(r=>r.day===f.start&&r.meal==='breakfast')?.portions,10);assert.ok(!kitchen.some(r=>r.day===f.end&&r.meal==='breakfast'));
  assert.equal((await f.save({end:f.end+'T09:00',meals:JSON.stringify(saved.filter(m=>m.charge_kind!=='extra'))})).status,'saved');assert.equal(Number((await f.row()).total_cents),375000);assert.equal((await f.meals()).length,5);
  const revision=(await f.row()).revision;assert.equal((await f.save({discount:'999999999',discountReason:'Invalid discount'})).status,'invalid');assert.equal((await f.row()).revision,revision);
 }finally{await f.db.close();}
});

test('active confirmed rentals can add services, day passes, discounts and paid meals while receipts and earlier quotes stay frozen',async()=>{
 const f=await fixture(true);try{
  assert.equal((await f.save()).status,'saved');
  assert.equal((await f.mutate('state',{state:'quoted',confirmChange:'yes'})).status,'saved');
  assert.equal((await f.mutate('accept',{signer:'Sample organizer',acceptedOn:today,verified:'yes'})).status,'saved');
  assert.equal((await f.mutate('payment',{request:randomUUID(),amount:'150',paidOn:today,method:'cash'})).status,'saved');
  assert.equal((await f.mutate('state',{state:'confirmed',confirmChange:'yes'})).status,'saved');
  const original=JSON.stringify(await f.quote()),receipt=(await f.db.query<{snapshot:ReceiptFinancials}>('SELECT snapshot FROM rental_payment WHERE rental_id=$1',[f.id])).rows[0].snapshot;
  const extra:RentalMeal={day:f.end,meal:'lunch',portions:5,unit_cents:0,notes:'Additional group lunch',needs,charge_kind:'extra'};
  const change={amend:'yes',meals:JSON.stringify([...(await f.meals()),extra]),serviceChoices:JSON.stringify({...defaultRentalServices(),bonfire:true}),dayPasses:JSON.stringify([{id:randomUUID(),addedOn:today,visitors:2}]),discount:'100',discountReason:'Leadership adjustment'};
  assert.equal((await f.save(change)).status,'saved');const row=await f.row(),quote=await f.quote();assert.equal(row.state,'confirmed');assert.equal(row.reserved_count,50);assert.equal(row.rate_cents,3500);assert.equal(Number(row.total_cents),379000);
  assert.deepEqual(row.rooms,[f.room]);assert.equal(quote.pricing?.day_passes?.[0].visitors,2);assert.equal(quote.paymentAtQuote?.balance,364000);
  assert.equal((await f.db.query<{accepted_by:string|null}>('SELECT accepted_by FROM rental_agreement WHERE rental_id=$1 ORDER BY revision DESC LIMIT 1',[f.id])).rows[0].accepted_by,null);
  assert.equal(JSON.stringify((await f.db.query<{snapshot:RentalSnapshot}>('SELECT snapshot FROM rental_agreement WHERE rental_id=$1 ORDER BY revision LIMIT 1',[f.id])).rows[0].snapshot),original);
  assert.deepEqual((await f.db.query<{snapshot:ReceiptFinancials}>('SELECT snapshot FROM rental_payment WHERE rental_id=$1',[f.id])).rows[0].snapshot,receipt);
  for(const locale of ['en','es'] as const){const email=rentalQuoteEmail(locale,quote,f.id,row.agreement_revision);assert.ok(email.body.includes('100.00'));assert.ok(email.body.includes(locale==='en'?'Day passes':'Pases de día'));assert.ok(email.body.includes(locale==='en'?'Extra meal':'Comida adicional'));assert.ok(rentalReceiptEmail(locale,{id:'1',amount_cents:'15000',method:'cash',reference:'',paid_on:today,voided_at:null,snapshot:receipt}).body.includes('3,750.00'));}
  const base=await f.row();assert.equal((await f.save({...change,people:51,lodging:JSON.stringify({overnight:true,male:51,female:0,roomGroups:{[f.room]:'male'}})})).status,'headcountClosed');assert.equal((await f.row()).revision,base.revision);
 }finally{await f.db.close();}
});
