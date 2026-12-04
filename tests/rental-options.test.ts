import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {defaultRentalServices,rentalOptionsProblems,type RentalLodging} from '../lib/rental-options.ts';
import {issueInquiryForm,submitRentalInquiry,publicRentalInquiry,shareRentalQuote} from '../lib/rental-inquiries.ts';
import {writeRental,rentalBookings} from '../lib/camp-rentals.ts';
const secret='Fictional rental options secret '.repeat(3);
function form(values:Record<string,string|number>,rooms:number[]=[]){const f=new FormData();for(const[k,v]of Object.entries(values))f.set(k,String(v));for(const id of rooms)f.append('room',String(id));return f;}
test('overnight totals, day visits, cabin designations and mandatory services validate explicitly',()=>{
 const lodging:RentalLodging={overnight:true,male:7,female:5,roomGroups:{'1':'male','2':'female'}};
 const f=form({people:12,lodging:JSON.stringify(lodging),serviceChoices:JSON.stringify(defaultRentalServices())},[1,2]);
 assert.deepEqual(rentalOptionsProblems(f),[]);
 f.set('people','13');assert.ok(rentalOptionsProblems(f).some(i=>i.code==='lodgingTotal'));f.set('people','12');
 f.set('lodging',JSON.stringify({...lodging,male:null}));assert.ok(rentalOptionsProblems(f).some(i=>i.field==='lodging.male'&&i.code==='requiredField'));
 f.set('lodging',JSON.stringify({...lodging,roomGroups:{'1':'male'}}));assert.ok(rentalOptionsProblems(f).some(i=>i.field==='roomGroup.2'));
 f.set('lodging',JSON.stringify({overnight:false,male:0,female:0,roomGroups:{}}));assert.ok(rentalOptionsProblems(f).some(i=>i.code==='dayNoDorms'));f.delete('room');assert.deepEqual(rentalOptionsProblems(f),[]);
 f.set('serviceChoices',JSON.stringify({...defaultRentalServices(),cleaningDishwashing:false}));assert.ok(rentalOptionsProblems(f).some(i=>i.code==='requiredServices'));
 f.set('serviceChoices',JSON.stringify({...defaultRentalServices(),price:0}));assert.ok(rentalOptionsProblems(f).some(i=>i.field==='serviceChoices'));
});
test('requests, gender cabin capacity, shared quotes, agreement versions and receipts retain choices without new charges',async()=>{
 const db=new PGlite();try{
  for(const file of(await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
  const lodging:RentalLodging={overnight:true,male:27,female:23,roomGroups:{}},choices={...defaultRentalServices(),bonfire:true,privateRoom:true,snackShop:true,audiovisual:true};
  const request=form({...issueInquiryForm(secret),organization:'Fictional rental group',address:'Fictional address',contact:'Fictional organizer',email:'options@example.test',phone:'DEMO',name:'Fictional rental options',people:50,start:'2027-03-10T10:00',end:'2027-03-12T10:00',overnight:'yes',lodging:JSON.stringify(lodging),serviceChoices:JSON.stringify(choices),consent:'yes',meals:'[]'});
  const bad=new FormData();for(const[k,v]of request)bad.append(k,v);bad.set('overnight','no');assert.equal((await db.transaction(tx=>submitRentalInquiry(tx,bad,secret))).status,'invalid');
  const submitted=await db.transaction(tx=>submitRentalInquiry(tx,request,secret));assert.equal(submitted.status,'saved');
  const id=submitted.id!,token=submitted.path!.split('/').at(-1)!;
  assert.equal((await db.transaction(tx=>submitRentalInquiry(tx,request,secret))).path,submitted.path);
  let booking=(await rentalBookings(db)).find(r=>r.id===id)!;assert.deepEqual(booking.lodging,lodging);assert.deepEqual(booking.service_choices,choices);
  const original=(await publicRentalInquiry(db,token))!;assert.deepEqual(original.request.lodging,lodging);assert.deepEqual(original.request.serviceChoices,choices);
  const building=(await db.query<{id:number}>("INSERT INTO building(name) VALUES('Fictional rental capacity') RETURNING id")).rows[0].id;
  const rooms=(await db.query<{id:number;beds:number}>("INSERT INTO dorm(building_id,name,physical_beds) VALUES($1,'Male cabin',40),($1,'Female cabin',30) RETURNING id,physical_beds AS beds",[building])).rows;
  const male=rooms.find(r=>r.beds===40)!.id,female=rooms.find(r=>r.beds===30)!.id;
  const correct={...lodging,roomGroups:{[male]:'male',[female]:'female'}};
  const apply=async(operation:string,extra:Record<string,string|number>={},selected:number[]=[male,female])=>{booking=(await rentalBookings(db)).find(r=>r.id===id)!;return db.transaction(tx=>writeRental(tx,form({operation,id,revision:booking.revision,actor:'Fictional staff',reason:'Fictional reviewed change',...extra},selected)));};
  const values={customer:booking.customer_id,name:booking.name,start:booking.start,end:booking.end,people:50,days:2,rate:'10',turnover:0,meals:'[]',lodging:JSON.stringify(correct),serviceChoices:JSON.stringify(choices)};
  const wrong=await apply('save',{...values,lodging:JSON.stringify({...correct,roomGroups:{[male]:'male',[female]:'male'}})});assert.ok(wrong.issues?.some(i=>i.code==='cabinGenderCapacity'));
  assert.equal((await apply('save',values)).status,'saved');booking=(await rentalBookings(db)).find(r=>r.id===id)!;assert.equal(Number(booking.total_cents),100000);
  assert.equal((await apply('state',{state:'quoted',confirmChange:'yes'})).status,'saved');booking=(await rentalBookings(db)).find(r=>r.id===id)!;
  assert.equal((await db.transaction(tx=>shareRentalQuote(tx,id,booking.revision,'Fictional staff'))).status,'saved');
  const quote=(await publicRentalInquiry(db,token))!.quote!;assert.deepEqual(quote.lodging,correct);assert.equal(quote.cabinGroups.find(r=>r.name.includes('Female cabin'))?.group,'female');assert.deepEqual(quote.serviceChoices,choices);assert.equal(quote.total,100000);
  assert.equal((await apply('accept',{signer:'Fictional organizer',acceptedOn:'2026-01-01',verified:'yes'})).status,'saved');
  assert.equal((await apply('payment',{request:randomUUID(),amount:'150',method:'cash',paidOn:'2026-01-01'})).status,'saved');
  await db.query('UPDATE dorm SET default_usable_beds=4 WHERE id=$1',[female]);
  assert.ok((await apply('state',{state:'confirmed',confirmChange:'yes'})).issues?.some(i=>i.code==='cabinGenderCapacity'));
  await db.query('UPDATE dorm SET default_usable_beds=NULL WHERE id=$1',[female]);
  assert.equal((await apply('state',{state:'confirmed',confirmChange:'yes'})).status,'saved');
  assert.equal((await apply('payment',{request:randomUUID(),amount:'20',method:'cash',paidOn:'2026-01-01'})).status,'saved');
  const receipt=(await db.query<{snapshot:{agreement:{lodging:unknown;serviceChoices:unknown;total:number}}}>('SELECT snapshot FROM rental_payment WHERE rental_id=$1',[id])).rows[0];assert.deepEqual(receipt.snapshot.agreement.lodging,correct);assert.deepEqual(receipt.snapshot.agreement.serviceChoices,choices);assert.equal(receipt.snapshot.agreement.total,100000);
  assert.equal((await apply('save',{...values,amend:'yes',serviceChoices:JSON.stringify(defaultRentalServices())})).status,'saved');
  const versions=(await db.query<{snapshot:{serviceChoices:unknown}}>('SELECT snapshot FROM rental_agreement WHERE rental_id=$1 ORDER BY revision',[id])).rows;assert.deepEqual(versions[0].snapshot.serviceChoices,choices);assert.deepEqual(versions.at(-1)!.snapshot.serviceChoices,defaultRentalServices());assert.deepEqual((await publicRentalInquiry(db,token))!.request.serviceChoices,choices);
 }finally{await db.close();}
});
