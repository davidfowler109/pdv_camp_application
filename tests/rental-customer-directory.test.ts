import {defaultRentalServices} from '../lib/rental-options.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {writeRental,rentalCustomers,rentalBookings} from '../lib/camp-rentals.ts';
import {issueInquiryForm,submitRentalInquiry,publicRentalInquiry} from '../lib/rental-inquiries.ts';
import {matchingRentalCustomers} from '../lib/rental-customer-matching.ts';

const secret='Fictional-directory-test-secret-'.repeat(3);
const form=(values:Record<string,string|number>)=>{const f=new FormData();for(const [key,value]of Object.entries(values))f.set(key,String(value));return f;};
const details={customer:'new',customerName:'Fictional School',customerAddress:'Sample address',customerContact:'Sample organizer',customerPhone:'DEMO',customerEmail:'sample@example.test'};
const booking={operation:'save',revision:0,actor:'Fictional staff',name:'Sample picnic',start:'2027-06-10T12:00',end:'2027-06-10T17:00',people:50,turnover:0,pricingMode:'package',serviceChoices:JSON.stringify(defaultRentalServices()),lodging:JSON.stringify({overnight:false,male:0,female:0,roomGroups:{}}),meals:JSON.stringify([{day:'2027-06-10',meal:'lunch',portions:50,unit_cents:0,notes:''}])};
async function fixture(){
 const db=new PGlite();for(const file of (await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
 const apply=(values:Record<string,string|number>)=>db.transaction(tx=>writeRental(tx,form(values)));
 const row=async(id:string)=>(await rentalBookings(db)).find(r=>r.id===id)!;
 const mutate=async(id:string,operation:string,extra:Record<string,string|number>={})=>apply({operation,id,revision:(await row(id)).revision,actor:'Fictional staff',reason:'Fictional reviewed decision',...extra});
 const ready=async(id:string)=>{for(const [op,values]of [['state',{state:'quoted',confirmChange:'yes'}],['accept',{signer:'Sample signer',acceptedOn:'2026-01-01',verified:'yes'}],['payment',{request:randomUUID(),amount:'150',paidOn:'2026-01-01',method:'cash'}]] as [string,Record<string,string>][])assert.equal((await mutate(id,op,values)).status,'saved');};
 const inquire=()=>db.transaction(tx=>submitRentalInquiry(tx,form({...issueInquiryForm(secret),organization:'Fictional School',address:'Inquiry address',contact:'Inquiry organizer',phone:'INQUIRY',email:'sample@example.test',name:booking.name,start:booking.start,end:booking.end,people:50,overnight:'no',consent:'yes',meals:booking.meals}),secret));
 return {db,apply,row,mutate,ready,inquire};
}

test('inline booking creates a reusable customer once, rejects incomplete/duplicate saves, and preserves issued snapshots',async()=>{
 const f=await fixture();try{
  const id=randomUUID();
  assert.equal((await f.apply({...booking,...details,id,customerEmail:'bad'})).status,'invalid');
  assert.equal((await rentalCustomers(f.db)).length,0);
  assert.equal((await f.apply({...booking,...details,id,meals:'[]'})).status,'invalid');
  assert.equal((await rentalCustomers(f.db)).length,0);
  assert.equal((await f.apply({...booking,...details,id})).status,'saved');
  const customer=(await rentalCustomers(f.db))[0];assert.equal(customer.name,details.customerName);
  assert.equal((await f.row(id)).customer_id,customer.id);
  assert.equal((await f.apply({...booking,...details,id})).status,'stale');assert.equal((await rentalCustomers(f.db)).length,1);
  const duplicate=randomUUID();assert.equal((await f.apply({...booking,...details,id:duplicate,customerName:'  FICTIONAL-school  '})).status,'customerMatch');
  assert.equal((await rentalCustomers(f.db)).length,1);assert.equal((await rentalBookings(f.db)).length,1);
  assert.equal((await f.apply({...booking,id:duplicate,customer:customer.id})).status,'saved');assert.equal((await rentalCustomers(f.db)).length,1);
  const distinct=randomUUID();assert.equal((await f.apply({...booking,...details,id:distinct,distinctCustomer:'yes'})).status,'saved');assert.equal((await rentalCustomers(f.db)).length,2);
  await f.ready(id);
  const before=(await f.db.query('SELECT snapshot FROM rental_agreement WHERE rental_id=$1 ORDER BY revision',[id])).rows;
  const receipts=(await f.db.query('SELECT snapshot FROM rental_payment WHERE rental_id=$1',[id])).rows;
  assert.equal((await f.apply({operation:'customer',id:customer.id,revision:customer.revision,actor:'Fictional staff',reason:'Updated directory contact',name:customer.name,address:'New address',contact:'New contact',phone:'NEW',email:'new@example.test'})).status,'saved');
  assert.deepEqual((await f.db.query('SELECT snapshot FROM rental_agreement WHERE rental_id=$1 ORDER BY revision',[id])).rows,before);
  assert.deepEqual((await f.db.query('SELECT snapshot FROM rental_payment WHERE rental_id=$1',[id])).rows,receipts);
 }finally{await f.db.close();}
});

test('public inquiry stays out of directory until successful confirmation and promotion is retry-safe',async()=>{
 const f=await fixture();try{
  const inquiry=await f.inquire();assert.equal(inquiry.status,'saved');const id=inquiry.id!;
  assert.equal((await rentalCustomers(f.db)).length,0);assert.equal((await f.row(id)).customer_name,'Fictional School');
  assert.equal((await f.mutate(id,'state',{state:'confirmed',confirmChange:'yes'})).status,'invalid');assert.equal((await rentalCustomers(f.db)).length,0);
  const pending=await f.row(id);assert.equal((await f.mutate(id,'save',{...booking,operation:'save',revision:pending.revision,customer:pending.customer_id})).status,'saved');
  assert.equal((await rentalCustomers(f.db)).length,0);await f.ready(id);assert.equal((await rentalCustomers(f.db)).length,0);
  const revision=(await f.row(id)).revision;
  assert.equal((await f.mutate(id,'state',{state:'confirmed',confirmChange:'yes'})).status,'saved');
  assert.equal((await rentalCustomers(f.db)).length,1);assert.equal((await rentalCustomers(f.db))[0].id,pending.customer_id);
  assert.equal((await f.apply({operation:'state',id,revision,actor:'Fictional staff',reason:'Retry',state:'confirmed',confirmChange:'yes'})).status,'stale');assert.equal((await rentalCustomers(f.db)).length,1);
  assert.equal((await f.db.query("SELECT * FROM rental_history WHERE operation='customerFromConfirmation'")).rows.length,1);
 }finally{await f.db.close();}
});

test('matching inquiry requires staff choice; reuse never overwrites directory contacts or original request',async()=>{
 const f=await fixture();try{
  const first=randomUUID();assert.equal((await f.apply({...booking,...details,id:first})).status,'saved');const customer=(await rentalCustomers(f.db))[0];
  const inquiry=await f.inquire(),id=inquiry.id!,pending=await f.row(id);
  assert.equal((await rentalCustomers(f.db)).length,1);
  assert.equal((await f.mutate(id,'save',{...booking,revision:pending.revision,customer:pending.customer_id})).status,'saved');await f.ready(id);
  assert.equal((await f.mutate(id,'state',{state:'confirmed',confirmChange:'yes'})).status,'customerMatch');
  assert.equal((await f.row(id)).state,'quoted');assert.equal((await rentalCustomers(f.db)).length,1);
  const original=(await f.db.query('SELECT snapshot FROM rental_agreement WHERE rental_id=$1 ORDER BY revision',[id])).rows;
  const current=await f.row(id);assert.equal((await f.mutate(id,'save',{...booking,revision:current.revision,customer:customer.id})).status,'saved');
  assert.equal((await f.mutate(id,'accept',{signer:'Sample signer',acceptedOn:'2026-01-01',verified:'yes'})).status,'saved');
  assert.equal((await f.mutate(id,'state',{state:'confirmed',confirmChange:'yes'})).status,'saved');
  assert.equal((await f.row(id)).customer_id,customer.id);assert.deepEqual((await rentalCustomers(f.db))[0],customer);
  assert.deepEqual((await f.db.query('SELECT snapshot FROM rental_agreement WHERE rental_id=$1 ORDER BY revision LIMIT $2',[id,original.length])).rows,original);
  const view=await publicRentalInquiry(f.db,inquiry.path!.split('/').at(-1)!);assert.equal(view?.request.address,'Inquiry address');assert.equal(view?.request.contact,'Inquiry organizer');
  // A second request may explicitly represent a separate organization sharing a contact.
  const separate=await f.inquire(),sid=separate.id!,s=await f.row(sid);
  assert.equal((await f.mutate(sid,'save',{...booking,revision:s.revision,customer:s.customer_id})).status,'saved');await f.ready(sid);
  assert.equal((await f.mutate(sid,'state',{state:'confirmed',confirmChange:'yes',distinctCustomer:'yes'})).status,'saved');assert.equal((await rentalCustomers(f.db)).length,2);
 }finally{await f.db.close();}
});

test('customer suggestions normalize names and emails without automatically merging contacts',()=>{
 const customers=[{id:'one',name:'Iglesia Ficción',email:'Shared@example.test'},{id:'two',name:'Other organization',email:'other@example.test'}];
 assert.deepEqual(matchingRentalCustomers(customers,'IGLESIA-FICCION','').map(c=>c.id),['one']);
 assert.deepEqual(matchingRentalCustomers(customers,'different',' shared@EXAMPLE.test ').map(c=>c.id),['one']);
 assert.deepEqual(matchingRentalCustomers(customers,'',''),[]);
 assert.deepEqual(matchingRentalCustomers(customers,'Iglesia Ficción','','one'),[]);
});
