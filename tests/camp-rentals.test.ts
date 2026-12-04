import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {writeRental,rentalBookings,type RentalMeal} from '../lib/camp-rentals.ts';
import {facilityDateSummary} from '../lib/facility-date-summary.ts';
import {roomConflict} from '../lib/facilities.ts';

function form(values:Record<string,string|number>,rooms:number[]=[]){const f=new FormData();for(const [k,v]of Object.entries(values))f.set(k,String(v));for(const id of rooms)f.append('room',String(id));return f;}
async function fixture(){
 const db=new PGlite();for(const file of (await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
 const customer=randomUUID(),id=randomUUID();const apply=(f:FormData)=>db.transaction(tx=>writeRental(tx,f));
 assert.equal((await apply(form({operation:'customer',id:customer,revision:0,actor:'Fictional staff',name:'Sample school',address:'Fictional address',contact:'Sample organizer',phone:'DEMO',email:'sample@example.test'}))).status,'saved');
 const building=(await db.query<{id:number}>("INSERT INTO building(name) VALUES('Rental fixture') RETURNING id")).rows[0].id;
 const room=(await db.query<{id:number}>("INSERT INTO dorm(building_id,name,physical_beds) VALUES($1,'Rental cabin',80) RETURNING id",[building])).rows[0].id;
 const meal:RentalMeal={day:'2027-02-10',meal:'lunch',portions:60,unit_cents:200,notes:'Fictional group note'};
 const values={operation:'save',id,revision:0,actor:'Fictional staff',customer,name:'Sample school rental',start:'2027-02-10T08:00',end:'2027-02-12T17:00',people:60,days:3,rate:'15',turnover:60,meals:JSON.stringify([meal]),services:'Dorms and camp access',terms:'Fictional agreed terms'};
 const revision=async()=>Number((await db.query<{revision:number}>('SELECT revision FROM camp_rental WHERE id=$1',[id])).rows[0].revision);
 const operation=async(op:string,extra:Record<string,string|number>={})=>apply(form({operation:op,id,revision:await revision(),actor:'Fictional staff',reason:'Fixture decision',...extra}));
 const confirm=async()=>{const total=Number((await rentalBookings(db)).find(b=>b.id===id)!.total_cents);assert.equal((await operation('payment',{request:randomUUID(),amount:String(Math.min(15000,total)/100),method:'cash',paidOn:'2026-01-01'})).status,'saved');assert.equal((await operation('state',{state:'quoted',confirmChange:'yes'})).status,'saved');assert.equal((await operation('accept',{signer:'Sample organizer',acceptedOn:'2026-01-01',verified:'yes'})).status,'saved');return operation('state',{state:'confirmed',confirmChange:'yes'});};
 return {db,apply,id,customer,room,values,revision,operation,confirm};
}
test('rental agreement bills reserved full days and meals; attendance, payment retries and receipts preserve charges',async()=>{
 const f=await fixture();try{
  assert.equal((await f.apply(form(f.values,[f.room]))).status,'saved');
  let summary=await facilityDateSummary(f.db,'2027-02-10T09:00','2027-02-10T10:00','');
  assert.equal(summary.find(r=>r.id===f.id)?.tentative,true);
  assert.equal((await facilityDateSummary(f.db,'2027-02-10T09:00','2027-02-10T10:00',f.id)).length,0);
  await assert.rejects(()=>facilityDateSummary(f.db,'bad','2027-02-10T10:00',''));
  let booking=(await rentalBookings(f.db))[0];assert.equal(Number(booking.total_cents),282000);
  assert.equal(await roomConflict(f.db,[f.room],'2027-02-10T09:00','2027-02-10T10:00',0,null,true),undefined);
  assert.equal((await f.operation('state',{state:'confirmed',confirmChange:'yes'})).status,'invalid');
  assert.equal((await f.operation('state',{state:'quoted',confirmChange:'yes'})).status,'saved');
  assert.equal((await f.operation('state',{state:'confirmed',confirmChange:'yes'})).status,'acceptance');
  assert.equal((await f.operation('accept',{signer:'Sample organizer',acceptedOn:'2026-01-01',verified:'yes'})).status,'saved');
  assert.equal((await f.operation('state',{state:'confirmed',confirmChange:'yes'})).status,'depositRequired');
  assert.equal((await f.operation('payment',{request:randomUUID(),amount:'150',method:'cash',paidOn:'2026-01-01'})).status,'saved');
  assert.equal((await f.operation('state',{state:'confirmed',confirmChange:'yes'})).status,'saved');
  summary=await facilityDateSummary(f.db,'2027-02-12T17:30','2027-02-12T18:00','');
  assert.equal(summary.find(r=>r.id===f.id)?.tentative,undefined);
  assert.ok(summary.find(r=>r.id===f.id)?.rooms.some(r=>r.includes('Rental cabin')));
  assert.equal((await facilityDateSummary(f.db,'2027-02-12T18:00','2027-02-12T19:00','')).length,0);
  assert.ok(await roomConflict(f.db,[f.room],'2027-02-12T17:30','2027-02-12T18:00',0,null,true));
  assert.equal(await roomConflict(f.db,[f.room],'2027-02-12T18:00','2027-02-12T19:00',0,null,true),undefined);
  assert.equal((await f.operation('attendance',{actual:42})).status,'saved');
  booking=(await rentalBookings(f.db))[0];assert.equal(booking.actual_count,42);assert.equal(Number(booking.total_cents),282000);
  const payment=form({operation:'payment',id:f.id,revision:await f.revision(),actor:'Fictional staff',request:randomUUID(),amount:'100.00',method:'yappy',reference:'FICTIONAL-123',paidOn:'2026-01-01'});
  assert.equal((await f.apply(payment)).status,'saved');assert.equal((await f.apply(payment)).status,'saved');
  const receipts=(await f.db.query<{id:string;snapshot:{balance:number;agreement:{customer:{name:string}}}}>('SELECT id,snapshot FROM rental_payment WHERE amount_cents=10000')).rows;assert.equal(receipts.length,1);assert.equal(receipts[0].snapshot.balance,257000);
  assert.equal((await f.operation('payment',{request:randomUUID(),amount:'9999',method:'cash',paidOn:'2026-01-01'})).status,'overpayment');
  const old=(await f.db.query<{snapshot:unknown}>('SELECT snapshot FROM rental_agreement WHERE rental_id=$1',[f.id])).rows[0].snapshot;
  assert.equal((await f.apply(form({...f.values,revision:await f.revision(),people:50,meals:'[]',reason:'Approved headcount amendment'},[f.room]))).status,'acceptance');
  assert.equal((await f.apply(form({...f.values,revision:await f.revision(),people:50,meals:'[]',reason:'Approved headcount amendment',amend:'yes'},[f.room]))).status,'saved');
  assert.equal((await f.db.query<{state:string}>('SELECT state FROM camp_rental WHERE id=$1',[f.id])).rows[0].state,'confirmed');
  assert.equal((await f.operation('state',{state:'completed',confirmChange:'yes'})).status,'acceptance');
  assert.deepEqual((await f.db.query<{snapshot:unknown}>('SELECT snapshot FROM rental_agreement WHERE rental_id=$1 ORDER BY revision',[f.id])).rows[0].snapshot,old);
  assert.equal((await f.operation('void',{payment:receipts[0].id,confirmChange:'yes'})).status,'saved');
  assert.ok((await f.db.query<{voided_at:Date|null}>('SELECT voided_at FROM rental_payment WHERE amount_cents=10000')).rows[0].voided_at);
  assert.equal((await f.operation('state',{state:'cancelled',confirmChange:'yes'})).status,'saved');
  assert.equal(await roomConflict(f.db,[f.room],'2027-02-10T09:00','2027-02-10T10:00',0,null,true),undefined);
 }finally{await f.db.close();}
});
test('afternoon picnic saves with one meal, one full day and no dorms; validation names the exact failed fields',async()=>{
 const f=await fixture();try{
  const picnic={...f.values,name:'Fictional afternoon picnic',start:'2027-02-10T12:00',end:'2027-02-10T17:00',people:30,days:1,rate:'0',meals:JSON.stringify([{day:'2027-02-10',meal:'lunch',portions:30,unit_cents:200,notes:''}])};
  const invalid=await f.apply(form({...picnic,end:picnic.start,actor:''}));
  assert.equal(invalid.status,'invalid');assert.ok(invalid.issues?.some(i=>i.field==='actor'&&i.code==='requiredField'));assert.ok(invalid.issues?.some(i=>i.field==='end'&&i.code==='departureAfterArrival'));
  assert.equal((await rentalBookings(f.db)).length,0);
  const badMeal=await f.apply(form({...picnic,meals:JSON.stringify([{day:'2027-02-11',meal:'lunch',portions:31,unit_cents:200}])}));
  assert.ok(badMeal.issues?.some(i=>i.field==='meals.0.day'&&i.code==='mealInDates'));assert.ok(badMeal.issues?.some(i=>i.field==='meals.0.portions'&&i.code==='mealWithinCount'));
  assert.equal((await f.apply(form(picnic))).status,'saved');
  const saved=(await rentalBookings(f.db))[0];assert.equal(Number(saved.total_cents),6000);assert.equal(saved.billable_days,1);assert.deepEqual(saved.rooms,[]);
  assert.equal((await f.confirm()).status,'saved');
 }finally{await f.db.close();}
});
test('rental validation rejects partial days, invalid meals, insufficient beds and stale edits without partial writes',async()=>{
 const f=await fixture();try{
  for(const override of [{days:'1.5'},{people:81},{meals:JSON.stringify([{day:'2027-02-13',meal:'lunch',portions:1,unit_cents:0}])},{end:'2027-02-09T08:00'}]){
   const result=await f.apply(form({...f.values,...override},[f.room]));assert.notEqual(result.status,'saved');assert.equal((await rentalBookings(f.db)).length,0);
  }
  assert.equal((await f.apply(form(f.values,[f.room]))).status,'saved');
  assert.equal((await f.apply(form({...f.values,revision:0,name:'Stale overwrite'},[f.room]))).status,'stale');
  assert.equal((await f.apply(form({...f.values,revision:await f.revision()},[f.room]))).status,'reason');
  assert.equal((await rentalBookings(f.db))[0].name,f.values.name);
 }finally{await f.db.close();}
});
test('confirmed rentals conflict with events, visits, camp weeks and other rentals; tentative requests do not hold rooms',async()=>{
 const f=await fixture();try{
  assert.equal((await f.apply(form(f.values,[f.room]))).status,'saved');
  const event=randomUUID();await f.db.query("INSERT INTO special_event(id,name,starts_at,ends_at,turnover_minutes,capacity,day_attendance,overnight_attendance) VALUES($1,'Sample event','2027-02-10 08:00','2027-02-12 17:00',0,100,true,true)",[event]);await f.db.query('INSERT INTO event_room_reservation(event_id,dorm_id) VALUES($1,$2)',[event,f.room]);
  assert.equal((await f.confirm()).status,'conflict');assert.equal((await rentalBookings(f.db))[0].state,'quoted');
  assert.ok((await facilityDateSummary(f.db,f.values.start,f.values.end,f.id)).some(r=>r.kind==='event'&&r.id===event));
  assert.ok(!(await facilityDateSummary(f.db,f.values.start,f.values.end,event,'event')).some(r=>r.id===event));
  await f.db.query('UPDATE special_event SET cancelled_at=CURRENT_TIMESTAMP WHERE id=$1',[event]);
  const visit=randomUUID();await f.db.query("INSERT INTO church_visit(id,name,church_name,purpose,leader_name,leader_email,leader_phone,starts_at,ends_at,expected_students,expected_adults,expected_leaders) VALUES($1,'Sample visit','Sample church','Fixture','Sample leader','sample@example.test','DEMO','2027-02-10 08:00','2027-02-12 17:00',60,0,1)",[visit]);
  await f.db.query('INSERT INTO visit_room_reservation(visit_id,dorm_id) VALUES($1,$2)',[visit,f.room]);
  assert.equal((await f.operation('state',{state:'confirmed',confirmChange:'yes'})).status,'conflict');
  const visitSummary=await facilityDateSummary(f.db,f.values.start,f.values.end,f.id);
  assert.ok(visitSummary.some(r=>r.kind==='visit'&&r.id===visit));assert.ok(!visitSummary.some(r=>r.id===event));
  assert.ok(!(await facilityDateSummary(f.db,f.values.start,f.values.end,visit,'visit')).some(r=>r.id===visit));
  await f.db.query('UPDATE church_visit SET cancelled_at=CURRENT_TIMESTAMP WHERE id=$1',[visit]);
  const week=(await f.db.query<{id:number}>("INSERT INTO camp_week(name,minimum_age,maximum_age,capacity,starts_on,ends_on) VALUES('Sample camp',7,12,100,'2027-02-10','2027-02-12') RETURNING id")).rows[0].id;
  await f.db.query("INSERT INTO weekly_dorm(week_id,dorm_id,minimum_age,maximum_age,gender_group,in_service,guest_beds) VALUES($1,$2,7,12,'female',true,0)",[week,f.room]);
  assert.equal((await f.operation('state',{state:'confirmed',confirmChange:'yes'})).status,'conflict');
  assert.ok((await facilityDateSummary(f.db,'2027-02-12','2027-02-12','','camp',true)).some(r=>r.kind==='camp'));
  assert.ok(!(await facilityDateSummary(f.db,'2027-02-10','2027-02-12',String(week),'camp',true)).some(r=>r.kind==='camp'&&r.id===String(week)));
  await assert.rejects(()=>facilityDateSummary(f.db,'2027-02-12','2027-02-11','','camp',true));
  const campSummary=await facilityDateSummary(f.db,'2027-02-12T23:00','2027-02-13T00:00',f.id);
  assert.ok(campSummary.some(r=>r.kind==='camp'));assert.ok(!campSummary.some(r=>r.id===visit));
  assert.ok(!(await facilityDateSummary(f.db,'2027-02-13T00:00','2027-02-13T01:00',f.id)).some(r=>r.kind==='camp'));
  await f.db.query('UPDATE weekly_dorm SET in_service=false WHERE week_id=$1',[week]);
  assert.equal((await f.operation('state',{state:'confirmed',confirmChange:'yes'})).status,'saved');
  const second=randomUUID();assert.equal((await f.apply(form({...f.values,id:second},[f.room]))).status,'saved');
  const conflict=await roomConflict(f.db,[f.room],f.values.start,f.values.end,0,null,false);assert.ok(conflict);assert.equal(conflict.booking,f.values.name);
 }finally{await f.db.close();}
});
