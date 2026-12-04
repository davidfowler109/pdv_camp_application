import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {rentalPaymentSchedule,rentalPaymentProgress} from '../lib/rental-payment-schedule.ts';
import {rentalQuoteEmail,rentalReceiptEmail,type ReceiptFinancials} from '../lib/rental-document-email.ts';
import {rentalEmailHtml} from '../lib/rental-email-html.ts';
import {writeRental,rentalBookings,type RentalSnapshot} from '../lib/camp-rentals.ts';
test('reservation plus separate half-total installment and final balance allocate precisely in cents',()=>{
 const schedule=rentalPaymentSchedule(100000,'2027-04-20T10:00');
 assert.deepEqual(schedule.stages.map(s=>s.amount),[15000,50000,35000]);assert.equal(schedule.stages[1].due,'2027-04-06');assert.equal(schedule.stages[2].due,'2027-04-20');
 const first=rentalPaymentProgress(schedule,15000);assert.equal(first.balance,85000);assert.equal(first.next?.remaining,50000);assert.equal(first.next?.due,'2027-04-06');
 const second=rentalPaymentProgress(schedule,65000);assert.equal(second.balance,35000);assert.equal(second.next?.due,'2027-04-20');assert.equal(second.next?.remaining,35000);
 assert.equal(rentalPaymentProgress(schedule,100000).next,null);
 assert.equal(rentalPaymentProgress(schedule,30000).next?.remaining,35000);
 for(const total of [0,1,14999,15000,19999,30001,100001]){const s=rentalPaymentSchedule(total,'2027-01-03');assert.equal(s.stages.reduce((n,p)=>n+p.amount,0),total);assert.ok(s.stages.every(p=>p.amount>=0&&Number.isInteger(p.amount)));assert.equal(rentalPaymentProgress(s,total).balance,0);}
 assert.equal(rentalPaymentSchedule(100000,'2027-01-03').stages[1].due,'2026-12-20');
 assert.throws(()=>rentalPaymentSchedule(-1,'2027-01-01'));assert.equal(rentalPaymentProgress(schedule,100001).retained,1);
});
test('confirmation enforces recorded deposit; every receipt freezes balance and due dates across later payments, voids and amendments',async()=>{
 const db=new PGlite();try{
  for(const file of(await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
  const customer=randomUUID(),id=randomUUID();
  const apply=async(operation:string,extra:Record<string,string|number>={})=>{const revision=operation==='customer'?0:(await rentalBookings(db)).find(r=>r.id===id)?.revision??0;const f=new FormData();for(const[k,v]of Object.entries({operation,id:operation==='customer'?customer:id,revision,actor:'Fictional payment staff',reason:'Fictional test decision',...extra}))f.set(k,String(v));return db.transaction(tx=>writeRental(tx,f));};
  assert.equal((await apply('customer',{name:'Fictional quote customer',address:'Fixture address',contact:'Fictional organizer',email:'payments@example.test',phone:'DEMO'})).status,'saved');
  const values={customer,name:'Fictional payment rental',people:10,days:1,rate:'100',start:'2027-04-20T10:00',end:'2027-04-21T10:00',turnover:0,meals:'[]'};
  assert.equal((await apply('save',values)).status,'saved');
  const quote=(await db.query<{snapshot:RentalSnapshot}>('SELECT snapshot FROM rental_agreement WHERE rental_id=$1',[id])).rows[0].snapshot;
  for(const locale of ['en','es'] as const){const email=rentalQuoteEmail(locale,quote,id,1);assert.ok(email.body.includes('2027-04-06'));assert.ok(email.body.includes('150.00'));assert.ok(email.body.includes('500.00'));assert.ok(email.body.includes('350.00'));assert.ok(!rentalEmailHtml(email.body+'\nhttps://example.test',null).includes('<a '));}
  assert.equal((await apply('state',{state:'quoted',confirmChange:'yes'})).status,'saved');assert.equal((await apply('accept',{signer:'Fictional organizer',acceptedOn:'2026-01-01',verified:'yes'})).status,'saved');
  assert.equal((await apply('state',{state:'confirmed',confirmChange:'yes'})).status,'depositRequired');
  const pay=async(amount:string)=>{const request=randomUUID(),data={request,amount,method:'cash',paidOn:'2026-01-01'};assert.equal((await apply('payment',data)).status,'saved');assert.equal((await apply('payment',data)).status,'saved');return (await db.query<{id:string;amount_cents:string;paid_on:string;method:string;reference:string;snapshot:ReceiptFinancials;voided_at:unknown}>('SELECT *,paid_on::text FROM rental_payment WHERE request_id=$1',[request])).rows[0];};
  const partial=await pay('50');assert.equal(partial.snapshot.paymentProgress?.next?.remaining,10000);assert.equal((await apply('state',{state:'confirmed',confirmChange:'yes'})).status,'depositRequired');assert.equal((await apply('void',{payment:partial.id,confirmChange:'yes'})).status,'saved');assert.equal((await apply('state',{state:'confirmed',confirmChange:'yes'})).status,'depositRequired');
  const first=await pay('150');assert.equal((await apply('state',{state:'confirmed',confirmChange:'yes'})).status,'saved');
  assert.equal(first.snapshot.balance,85000);assert.equal(first.snapshot.paymentProgress?.next?.remaining,50000);assert.equal(first.snapshot.paymentProgress?.next?.due,'2027-04-06');
  const frozen=JSON.stringify(first.snapshot);const second=await pay('500');assert.equal(second.snapshot.balance,35000);assert.equal(second.snapshot.paymentProgress?.next?.due,'2027-04-20');
  const final=await pay('350');assert.equal(final.snapshot.balance,0);assert.equal(final.snapshot.paymentProgress?.next,null);
  for(const locale of ['en','es'] as const){assert.ok(rentalReceiptEmail(locale,first).body.includes('2027-04-06'));assert.ok(rentalReceiptEmail(locale,first).body.includes('850.00'));assert.ok(rentalReceiptEmail(locale,final).body.includes(locale==='en'?'Paid in full':'Pagado en su totalidad'));}
  assert.equal((await apply('void',{payment:second.id,confirmChange:'yes'})).status,'saved');
  const replacement=await pay('500');assert.equal(replacement.snapshot.balance,0);assert.equal(replacement.snapshot.paidToDate,100000);
  assert.equal((await apply('save',{...values,rate:'200',amend:'yes'})).status,'saved');
  assert.equal(JSON.stringify((await db.query<{snapshot:ReceiptFinancials}>('SELECT snapshot FROM rental_payment WHERE id=$1',[first.id])).rows[0].snapshot),frozen);
  const revised=(await db.query<{snapshot:RentalSnapshot}>('SELECT snapshot FROM rental_agreement WHERE rental_id=$1 ORDER BY revision DESC',[id])).rows[0].snapshot;assert.equal(revised.paymentSchedule?.total,200000);
 }finally{await db.close();}
});
