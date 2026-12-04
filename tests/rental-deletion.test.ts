import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {writeRental} from '../lib/camp-rentals.ts';
import {canDeleteRental,canDeleteRentalCustomer} from '../lib/rental-deletion.ts';
import {issueInquiryForm,submitRentalInquiry,publicRentalInquiry,shareRentalQuote} from '../lib/rental-inquiries.ts';
const secret='Fictional-rental-deletion-test-secret-'.repeat(2);
const form=(values:Record<string,string|number>)=>{const f=new FormData();for(const [k,v]of Object.entries(values))f.set(k,String(v));return f;};
async function fixture(){
 const db=new PGlite();for(const file of (await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
 const apply=(f:FormData)=>db.transaction(tx=>writeRental(tx,f));
 const customer=randomUUID();
 const customerForm=form({operation:'customer',id:customer,revision:0,actor:'Fixture staff',name:'Fictional rental customer',address:'Private fixture address',contact:'Private fixture contact',phone:'DEMO',email:'sample@example.test'});
 assert.equal((await apply(customerForm)).status,'saved');
 const booking=async()=>{const id=randomUUID();const create=form({operation:'save',id,revision:0,actor:'Fixture staff',customer,name:'Fictional rental draft',start:'2027-04-10T12:00',end:'2027-04-10T17:00',people:10,days:1,rate:'10',turnover:0,meals:JSON.stringify([{day:'2027-04-10',meal:'lunch',portions:10,unit_cents:0,notes:'Private fixture meal note'}])});assert.equal((await apply(create)).status,'saved');return {id,create};};
 const mutate=async(id:string,operation:string,extra:Record<string,string|number>={})=>{const revision=(await db.query<{revision:number}>('SELECT revision FROM camp_rental WHERE id=$1',[id])).rows[0].revision;return apply(form({operation,id,revision,actor:'Fixture staff',reason:'Remove unused test entry',...extra}));};
 return {db,customer,customerForm,apply,booking,mutate};
}
test('deleting an unused draft requires confirmation and current revision; removes contents but preserves customer and minimal receipt',async()=>{
 const f=await fixture();try{
  const {id,create}=await f.booking();assert.equal((await f.mutate(id,'state',{state:'quoted',confirmChange:'yes'})).status,'saved');assert.equal(await canDeleteRental(f.db,id),true);assert.equal(await canDeleteRentalCustomer(f.db,f.customer),false);
  assert.equal((await f.mutate(id,'deleteRental')).status,'confirmDelete');
  assert.equal((await f.apply(form({operation:'deleteRental',id,revision:0,actor:'Fixture staff',reason:'Cleanup',confirmDelete:'yes'}))).status,'stale');
  assert.equal((await f.mutate(id,'deleteRental',{confirmDelete:'yes',reason:''})).status,'reason');
  assert.equal((await f.mutate(id,'deleteRental',{confirmDelete:'yes'})).status,'deleted');
  for(const table of ['camp_rental','rental_meal','rental_room_reservation','rental_agreement'])assert.equal((await f.db.query(`SELECT 1 FROM ${table}`)).rows.length,0);
  assert.equal((await f.db.query('SELECT 1 FROM rental_history WHERE rental_id=$1',[id])).rows.length,0);
  assert.equal((await f.db.query('SELECT 1 FROM rental_customer')).rows.length,1);assert.equal(await canDeleteRentalCustomer(f.db,f.customer),true);
  assert.equal((await f.apply(create)).status,'closed');
  assert.equal((await f.apply(form({operation:'deleteCustomer',id:f.customer,revision:1,actor:'Fixture staff',reason:'Unused customer cleanup',confirmDelete:'yes'}))).status,'deleted');
  assert.equal((await f.apply(f.customerForm)).status,'closed');
  const receipts=(await f.db.query('SELECT * FROM rental_deletion')).rows;assert.equal(receipts.length,2);assert.ok(!JSON.stringify(receipts).includes('Private fixture'));assert.ok(!JSON.stringify(receipts).includes('Fictional rental customer'));
 }finally{await f.db.close();}
});
test('payments, even voided, signed agreements, external quotes and confirmed history block rental deletion',async()=>{
 const f=await fixture();try{
  for(const protection of ['payment','voidedPayment','signed','externalQuote','confirmedCancelled']){
   const {id}=await f.booking();
   if(protection==='payment'||protection==='voidedPayment'){
    assert.equal((await f.mutate(id,'payment',{request:randomUUID(),amount:'1',method:'cash',paidOn:'2026-01-01'})).status,'saved');
    if(protection==='voidedPayment'){const p=(await f.db.query<{id:string}>('SELECT id FROM rental_payment WHERE rental_id=$1',[id])).rows[0];assert.equal((await f.mutate(id,'void',{payment:p.id,confirmChange:'yes'})).status,'saved');}
   }
   if(protection==='signed'||protection==='confirmedCancelled')assert.equal((await f.mutate(id,'accept',{signer:'Sample signer',acceptedOn:'2026-01-01',verified:'yes'})).status,'saved');
   if(protection==='externalQuote'||protection==='confirmedCancelled')assert.equal((await f.mutate(id,'state',{state:'quoted',confirmChange:'yes'})).status,'saved');
   if(protection==='externalQuote')assert.equal((await f.mutate(id,'markShared',{confirmChange:'yes'})).status,'saved');
   if(protection==='confirmedCancelled'){
    assert.equal((await f.mutate(id,'payment',{request:randomUUID(),amount:'100',method:'cash',paidOn:'2026-01-01'})).status,'saved');
    assert.equal((await f.mutate(id,'state',{state:'confirmed',confirmChange:'yes'})).status,'saved');assert.equal((await f.mutate(id,'state',{state:'cancelled',confirmChange:'yes'})).status,'saved');
   }
   assert.equal(await canDeleteRental(f.db,id),false);assert.equal((await f.mutate(id,'deleteRental',{confirmDelete:'yes'})).status,'protected');assert.equal((await f.db.query('SELECT id FROM camp_rental WHERE id=$1',[id])).rows.length,1);
  }
 }finally{await f.db.close();}
});
test('deleting public inquiries invalidates all private links and cannot be undone by retrying the original submission',async()=>{
 const f=await fixture();try{
  const input=form({...issueInquiryForm(secret),organization:'Fictional public customer',address:'Sample address',contact:'Sample organizer',phone:'DEMO',email:'public@example.test',name:'Sample picnic',start:'2027-04-10T12:00',end:'2027-04-10T17:00',people:'50',overnight:'no',consent:'yes',meals:'[]'});
  const submitted=await f.db.transaction(tx=>submitRentalInquiry(tx,input,secret)),token=submitted.path!.split('/').at(-1)!;assert.equal(submitted.status,'saved');
  assert.ok(await publicRentalInquiry(f.db,token));assert.equal((await f.mutate(submitted.id!,'deleteRental',{confirmDelete:'yes'})).status,'deleted');
  assert.equal(await publicRentalInquiry(f.db,token),null);assert.equal((await f.db.transaction(tx=>submitRentalInquiry(tx,input,secret))).status,'closed');
  assert.equal((await f.db.query('SELECT 1 FROM camp_rental')).rows.length,0);
  const next=form({...Object.fromEntries(input.entries()),...issueInquiryForm(secret)} as Record<string,string>);const shared=await f.db.transaction(tx=>submitRentalInquiry(tx,next,secret));
  const row=(await f.db.query<{customer_id:string}>('SELECT customer_id FROM camp_rental WHERE id=$1',[shared.id])).rows[0];
  assert.equal((await f.mutate(shared.id!,'save',{customer:row.customer_id,name:'Priced picnic',start:'2027-04-10T12:00',end:'2027-04-10T17:00',people:10,days:1,rate:'10',turnover:0,meals:'[]'})).status,'saved');
  assert.equal((await f.mutate(shared.id!,'state',{state:'quoted',confirmChange:'yes'})).status,'saved');
  const revision=(await f.db.query<{revision:number}>('SELECT revision FROM camp_rental WHERE id=$1',[shared.id])).rows[0].revision;
  assert.equal((await f.db.transaction(tx=>shareRentalQuote(tx,shared.id!,revision,'Fixture staff'))).status,'saved');
  assert.equal((await f.mutate(shared.id!,'deleteRental',{confirmDelete:'yes'})).status,'protected');
 }finally{await f.db.close();}
});
test('customer deletion respects references from earlier agreement versions after a customer relink',async()=>{
 const f=await fixture();try{
  const {id,create}=await f.booking(),other=randomUUID();
  const otherForm=new FormData();for(const [k,v]of f.customerForm.entries())otherForm.set(k,v);otherForm.set('id',other);assert.equal((await f.apply(otherForm)).status,'saved');
  create.set('revision','1');create.set('customer',other);create.set('reason','Staff confirmed existing customer');assert.equal((await f.apply(create)).status,'saved');
  assert.equal(await canDeleteRentalCustomer(f.db,f.customer),false);
  assert.equal((await f.apply(form({operation:'deleteCustomer',id:f.customer,revision:1,actor:'Fixture staff',reason:'Try protected cleanup',confirmDelete:'yes'}))).status,'protected');
  assert.equal((await f.mutate(id,'deleteRental',{confirmDelete:'yes'})).status,'deleted');assert.equal(await canDeleteRentalCustomer(f.db,f.customer),true);
 }finally{await f.db.close();}
});
