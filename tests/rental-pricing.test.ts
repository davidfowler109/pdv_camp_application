import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {packagePricing} from '../lib/rental-pricing.ts';
import {defaultRentalServices} from '../lib/rental-options.ts';
import {rentalPaymentProgress} from '../lib/rental-payment-schedule.ts';
import {writeRental,rentalBookings,type RentalSnapshot} from '../lib/camp-rentals.ts';
import {rentalQuoteEmail} from '../lib/rental-document-email.ts';
test('package tiers apply to the whole group; overnight nights, calendar-day cleaning and flat stay extras are separate',()=>{
 const input={people:50,start:'2027-05-10T10:00',end:'2027-05-14T10:00',overnight:true,services:defaultRentalServices(),options:{privateGuests:0,slideWeeks:1}};
 for(const[people,rate]of[[50,3500],[75,3500],[76,3200],[100,3200],[101,3000]]){const price=packagePricing({...input,people});assert.equal(price.rate,rate);assert.equal(price.total,people*4*rate+35000);assert.equal(price.days,4);assert.equal(price.calendarDays,5);}
 const extras=packagePricing({...input,services:{...input.services,bonfire:true,privateRoom:true,slideClimbing:true},options:{privateGuests:4,slideWeeks:2}});
 assert.equal(extras.total,50*4*3500+35000+5000+4*5000+5000);
 assert.throws(()=>packagePricing({...input,people:49}));assert.throws(()=>packagePricing({...input,services:{...input.services,privateRoom:true},options:{privateGuests:5,slideWeeks:1}}));
 for(const slideWeeks of [0,1,2,999]){const price=packagePricing({...input,services:{...input.services,slideClimbing:true},options:{privateGuests:0,slideWeeks}});assert.equal(price.lines.find(l=>l.kind==='slideClimbing')!.total,5000);assert.equal(price.lines.find(l=>l.kind==='slideClimbing')!.quantity,1);assert.equal(price.version,3);}
});
test('day visits include one meal and cleaning, with no overnight fees or duplicate cleaning',()=>{
 const p=packagePricing({people:50,start:'2027-05-10T10:00',end:'2027-05-10T17:00',overnight:false,services:defaultRentalServices(),options:{privateGuests:0,slideWeeks:1}});
 for(const people of [1,10,49])assert.equal(packagePricing({people,start:'2027-05-10T10:00',end:'2027-05-10T17:00',overnight:false,services:defaultRentalServices(),options:{privateGuests:0}}).total,people*2000);
 for(const people of [0,-1,1.5,10001])assert.throws(()=>packagePricing({people,start:'2027-05-10T10:00',end:'2027-05-10T17:00',overnight:false,services:defaultRentalServices(),options:{privateGuests:0}}));
 assert.equal(p.rate,2000);assert.equal(p.total,100000);assert.equal(p.lines.find(l=>l.kind==='cleaning')?.total,0);assert.equal(p.noRefunds,true);
 assert.throws(()=>packagePricing({people:50,start:'2027-05-10T10:00',end:'2027-05-11T17:00',overnight:false,services:defaultRentalServices(),options:{privateGuests:0,slideWeeks:1}}));
});
test('package prices are calculated server-side; revisions retain excess payments without rewriting receipts',async()=>{
 const db=new PGlite();try{
  for(const file of(await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
  const customer=randomUUID(),id=randomUUID();const run=async(operation:string,extra:Record<string,string|number>={})=>{const revision=operation==='customer'?0:(await rentalBookings(db)).find(b=>b.id===id)?.revision??0,f=new FormData();for(const[k,v]of Object.entries({operation,id:operation==='customer'?customer:id,revision,actor:'Fictional package staff',reason:'Reviewed fictional adjustment',...extra}))f.set(k,String(v));return db.transaction(tx=>writeRental(tx,f));};
  assert.equal((await run('customer',{name:'Fictional group',address:'Fixture',contact:'Fictional contact',email:'price@example.test',phone:'DEMO'})).status,'saved');
  const values={pricingMode:'package',customer,name:'Fictional day rental',people:75,start:'2027-05-10T10:00',end:'2027-05-10T17:00',turnover:0,lodging:JSON.stringify({overnight:false,male:0,female:0,roomGroups:{}}),serviceChoices:JSON.stringify(defaultRentalServices()),meals:JSON.stringify([{day:'2027-05-10',meal:'lunch',portions:75,unit_cents:999999,notes:''}])};
  assert.equal((await run('save',{...values,rate:'0.01',days:'300'})).status,'saved');let b=(await rentalBookings(db)).find(b=>b.id===id)!;assert.equal(Number(b.total_cents),150000);assert.equal(b.rate_cents,2000);assert.equal(b.billable_days,1);
  assert.equal((await db.query<{unit_cents:number}>('SELECT unit_cents FROM rental_meal WHERE rental_id=$1',[id])).rows[0].unit_cents,0);
  assert.equal((await run('save',{...values,meals:'[]'})).status,'invalid');assert.equal((await run('save',{...values,people:49})).status,'invalid');
  assert.equal((await run('payment',{request:randomUUID(),amount:'1500',method:'cash',paidOn:'2026-01-01'})).status,'saved');
  const old=(await db.query<{snapshot:unknown}>('SELECT snapshot FROM rental_payment WHERE rental_id=$1',[id])).rows[0].snapshot;
  assert.equal((await run('save',{...values,people:50,meals:JSON.stringify([{day:'2027-05-10',meal:'lunch',portions:50,unit_cents:0,notes:''}])})).status,'saved');
  const quote=(await db.query<{snapshot:RentalSnapshot}>('SELECT snapshot FROM rental_agreement WHERE rental_id=$1 ORDER BY revision DESC',[id])).rows[0].snapshot;
  assert.equal(quote.total,100000);assert.equal(quote.paymentAtQuote?.balance,0);assert.equal(quote.paymentAtQuote?.retained,50000);assert.equal(quote.paymentAtQuote?.next,null);
  assert.equal(rentalPaymentProgress(quote.paymentSchedule!,150000).retained,50000);
  assert.deepEqual((await db.query<{snapshot:unknown}>('SELECT snapshot FROM rental_payment WHERE rental_id=$1',[id])).rows[0].snapshot,old);
  assert.equal((await run('payment',{request:randomUUID(),amount:'1',method:'cash',paidOn:'2026-01-01'})).status,'overpayment');
  for(const locale of ['en','es'] as const){const email=rentalQuoteEmail(locale,quote,id,3);assert.ok(email.body.includes(locale==='en'?'non-refundable':'no reembolsable'));assert.ok(email.body.includes('500.00'));}
  const overnightId=randomUUID(),overnightForm=new FormData();
  for(const[k,v]of Object.entries({...values,id:overnightId,operation:'save',revision:0,actor:'Fictional staff',people:50,start:'2027-05-10T10:00',end:'2027-05-14T10:00',lodging:JSON.stringify({overnight:true,male:25,female:25,roomGroups:{}}),meals:'[]'}))overnightForm.set(k,String(v));
  assert.equal((await db.transaction(tx=>writeRental(tx,overnightForm))).status,'saved');
  const overnight=(await rentalBookings(db)).find(r=>r.id===overnightId)!;assert.equal(overnight.billable_days,4);assert.equal(Number(overnight.total_cents),735000);
  assert.equal((await db.query('SELECT day,meal FROM rental_meal WHERE rental_id=$1',[overnightId])).rows.length,12);
  const smallId=randomUUID(),smallForm=new FormData();
  for(const[k,v]of Object.entries({...values,id:smallId,operation:'save',revision:0,actor:'Fictional staff',people:1,meals:JSON.stringify([{day:'2027-05-10',meal:'lunch',portions:1,unit_cents:0,notes:''}])}))smallForm.set(k,String(v));
  assert.equal((await db.transaction(tx=>writeRental(tx,smallForm))).status,'saved');
  assert.equal(Number((await rentalBookings(db)).find(r=>r.id===smallId)!.total_cents),2000);
  const past={...values,start:'2001-05-10T10:00',end:'2001-05-10T17:00',people:50,meals:JSON.stringify([{day:'2001-05-10',meal:'lunch',portions:50,unit_cents:0,notes:''}])};
  assert.equal((await run('save',past)).status,'saved');assert.equal((await run('save',{...past,people:51,meals:JSON.stringify([{day:'2001-05-10',meal:'lunch',portions:51,unit_cents:0,notes:''}])})).status,'headcountClosed');
 }finally{await db.close();}
});
