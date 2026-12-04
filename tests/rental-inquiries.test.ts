import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {issueInquiryForm,submitRentalInquiry,publicRentalInquiry,shareRentalQuote} from '../lib/rental-inquiries.ts';
import {writeRental,rentalBookings} from '../lib/camp-rentals.ts';
const secret='Fictional-test-signing-secret-'.repeat(3);
async function setup(){const db=new PGlite();for(const file of (await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));return db;}
function request(overrides:Record<string,string>={}){const f=new FormData();for(const [k,v]of Object.entries({...issueInquiryForm(secret),organization:'Fictional school',address:'Sample address',contact:'Sample organizer',phone:'DEMO',email:'sample@example.test',name:'Sample picnic',start:'2027-03-10T12:00',end:'2027-03-10T17:00',people:'50',overnight:'no',notes:'Own original request',consent:'yes',meals:JSON.stringify([{day:'2027-03-10',meal:'lunch',portions:30,unit_cents:999999,notes:'Original group meal request'}]),...overrides}))f.set(k,v);return f;}
test('public inquiry creates one unpriced request and separate customer, with a private idempotent acknowledgment',async()=>{
 const db=await setup();try{
  const form=request(),result=await db.transaction(tx=>submitRentalInquiry(tx,form,secret));assert.equal(result.status,'saved');assert.ok(result.path);
  assert.equal((await db.transaction(tx=>submitRentalInquiry(tx,form,secret))).path,result.path);
  const bookings=await rentalBookings(db);assert.equal(bookings.length,1);assert.equal(bookings[0].price_ready,false);assert.deepEqual(bookings[0].rooms,[]);assert.equal(bookings[0].state,'inquiry');
  assert.equal((await db.query('SELECT * FROM rental_customer')).rows.length,1);
  const token=result.path!.split('/').at(-1)!;
  const acknowledgment=await publicRentalInquiry(db,token);assert.ok(acknowledgment);assert.equal(acknowledgment.quote,null);assert.equal(acknowledgment.request.organization,'Fictional school');assert.equal((acknowledgment.request.meals as {unit_cents:number}[])[0].unit_cents,0);
  assert.equal(await publicRentalInquiry(db,'not-a-token'),null);assert.equal(await publicRentalInquiry(db,'A'.repeat(43)),null);
  assert.equal(await publicRentalInquiry(db,token,Date.now()+181*86400000),null);
  form.set('people','31');assert.equal((await db.transaction(tx=>submitRentalInquiry(tx,form,secret))).status,'invalid');
  assert.equal((await rentalBookings(db)).length,1);
 }finally{await db.close();}
});
test('sharing is explicit, excludes private staff data, and edits require sharing the new agreement version',async()=>{
 const db=await setup();try{
  const submitted=await db.transaction(tx=>submitRentalInquiry(tx,request(),secret)),id=submitted.id!,token=submitted.path!.split('/').at(-1)!;
  const current=async()=>(await rentalBookings(db)).find(r=>r.id===id)!;
  const mutate=async(operation:string,extra:Record<string,string>={})=>{const b=await current(),f=new FormData();for(const [k,v]of Object.entries({operation,id,revision:String(b.revision),actor:'Fictional leader',reason:'Internal staff reason never shared',...extra}))f.set(k,v);return db.transaction(tx=>writeRental(tx,f));};
  assert.equal((await mutate('state',{state:'quoted',confirmChange:'yes'})).status,'invalid');
  assert.equal((await db.transaction(tx=>shareRentalQuote(tx,id,1,'Fictional leader'))).status,'invalid');
  const b=await current();assert.equal((await mutate('save',{customer:b.customer_id,name:b.name,start:b.start,end:b.end,people:'30',days:'1',rate:'10',turnover:'0',services:'Public service details',terms:'Public agreed terms',meals:JSON.stringify([{day:'2027-03-10',meal:'lunch',portions:30,unit_cents:200,notes:'PRIVATE KITCHEN NOTE'}])})).status,'saved');
  assert.equal((await mutate('state',{state:'quoted',confirmChange:'yes'})).status,'saved');
  assert.equal((await publicRentalInquiry(db,token))!.quote,null);
  const quoteRevision=(await current()).revision;
  const shared=await db.transaction(tx=>shareRentalQuote(tx,id,quoteRevision,'Fictional leader'));assert.equal(shared.status,'saved');
  const view=(await publicRentalInquiry(db,token))!;assert.equal(view.quote?.total,36000);assert.equal(view.quote?.services,'Public service details');
  assert.ok(!JSON.stringify(view).includes('PRIVATE KITCHEN NOTE'));assert.ok(!JSON.stringify(view).includes('Internal staff reason'));assert.ok(!JSON.stringify(view).includes('recorded_by'));
  const firstRevision=(await current()).revision;
  assert.equal((await mutate('attendance',{actual:'20'})).status,'closed');
  assert.equal((await mutate('save',{customer:b.customer_id,name:b.name,start:b.start,end:b.end,people:'30',days:'1',rate:'11',turnover:'0',meals:'[]'})).status,'saved');
  assert.equal((await publicRentalInquiry(db,token))!.quote,null);
  assert.equal((await db.transaction(tx=>shareRentalQuote(tx,id,firstRevision,'Fictional leader'))).status,'stale');
 }finally{await db.close();}
});
test('public input cannot update an existing customer, bypass consent, invent prices or submit unlimited requests',async()=>{
 const db=await setup();try{
  const invalid=request({consent:''});assert.ok((await db.transaction(tx=>submitRentalInquiry(tx,invalid,secret))).issues?.some(i=>i.field==='consent'));
  const tampered=request();tampered.set('signature','bad');assert.equal((await db.transaction(tx=>submitRentalInquiry(tx,tampered,secret))).status,'invalid');
  const expired=request();Object.entries(issueInquiryForm(secret,Date.now()-2*86400000)).forEach(([k,v])=>expired.set(k,v));assert.equal((await db.transaction(tx=>submitRentalInquiry(tx,expired,secret))).status,'invalid');
  for(let i=0;i<5;i++)assert.equal((await db.transaction(tx=>submitRentalInquiry(tx,request({customer:randomUUID(),state:'confirmed',rate:'-1'}),secret))).status,'saved');
  const limited=await db.transaction(tx=>submitRentalInquiry(tx,request(),secret));assert.equal(limited.limited,true);
  assert.equal((await db.query('SELECT * FROM rental_customer')).rows.length,5);assert.equal((await rentalBookings(db)).filter(r=>r.state==='confirmed').length,0);
 }finally{await db.close();}
});

test('day inquiries accept small groups without collecting meal details; overnight inquiries retain the minimum',async()=>{
 const db=await setup();try{
  for(const people of ['1','49']){
   const input=request({people});input.delete('meals');
   const result=await db.transaction(tx=>submitRentalInquiry(tx,input,secret));assert.equal(result.status,'saved');
   assert.equal((await db.query('SELECT * FROM rental_meal WHERE rental_id=$1',[result.id])).rows.length,0);
   const view=await publicRentalInquiry(db,result.path!.split('/').at(-1)!);assert.deepEqual(view?.request.meals,[]);
  }
  const overnight=request({people:'49',overnight:'yes',end:'2027-03-11T10:00',lodging:JSON.stringify({overnight:true,male:25,female:24,roomGroups:{}})});overnight.delete('meals');
  assert.ok((await db.transaction(tx=>submitRentalInquiry(tx,overnight,secret))).issues?.some(i=>i.field==='people'&&i.code==='minimumRental'));
  const zero=request({people:'0'});zero.delete('meals');assert.equal((await db.transaction(tx=>submitRentalInquiry(tx,zero,secret))).status,'invalid');
 }finally{await db.close();}
});
