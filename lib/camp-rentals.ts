import {randomUUID} from 'node:crypto';
import {matchingRentalCustomers} from './rental-customer-matching.ts';
import {reconcileRentalMeals} from './rental-meal-editing.ts';
import type {RentalDayPass} from './rental-quote-adjustments.ts';
import {pricingFromForm,RentalPricingError,type RentalPricing} from './rental-pricing.ts';
import {rentalPaymentSchedule,rentalPaymentProgress,type RentalPaymentSchedule} from './rental-payment-schedule.ts';
import {defaultRentalServices,normalizeRentalLodging,normalizeRentalServices,rentalGenderCapacity,rentalOptionsProblems,type RentalLodging,type RentalServiceChoices} from './rental-options.ts';
import type {Database} from './database.ts';
import {integer} from './housing.ts';
import {dateParts,panamaDate} from './registration.ts';
import {lockFacilityRooms,roomConflict,validFacilityTime} from './facilities.ts';
import {rentalProblems,type RentalIssue} from './rental-validation.ts';
import {canDeleteRental,canDeleteRentalCustomer} from './rental-deletion.ts';
import {normalizeMealNeeds,type RentalMealNeeds} from './rental-meal-needs.ts';

export const rentalId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const rentalStates=['inquiry','quoted','confirmed','completed','cancelled'] as const;
export type RentalMeal={day:string;meal:'breakfast'|'lunch'|'dinner';portions:number;unit_cents:number;notes:string;needs?:RentalMealNeeds|null;charge_kind?:'included'|'extra'};
export type RentalCustomer={id:string;revision:number;name:string;address:string;contact:string;phone:string;email:string;in_directory?:boolean};
export type Rental={id:string;customer_id:string;revision:number;agreement_revision:number;name:string;start:string;end:string;turnover_minutes:number;reserved_count:number;billable_days:number;rate_cents:number;total_cents:string|number;state:typeof rentalStates[number];actual_count:number|null;services:string;terms:string;rooms:number[];price_ready:boolean;customer_name?:string;day_passes?:RentalDayPass[];lodging?:RentalLodging|null;service_choices?:RentalServiceChoices|null;pricing?:RentalPricing|null};
export type RentalSnapshot={customer:RentalCustomer;name:string;start:string;end:string;turnover:number;people:number;days:number;rate:number;total:number;services:string;terms:string;rooms:{id:number;name:string;beds:number}[];meals:RentalMeal[];lodging?:RentalLodging|null;serviceChoices?:RentalServiceChoices|null;priced?:boolean;dayPasses?:RentalDayPass[];paymentSchedule?:RentalPaymentSchedule;pricing?:RentalPricing;paymentAtQuote?:ReturnType<typeof rentalPaymentProgress>};
export type RentalResult={status:'saved'|'deleted'|'protected'|'confirmDelete'|'invalid'|'stale'|'denied'|'unavailable'|'conflict'|'capacity'|'reason'|'acceptance'|'closed'|'overpayment'|'depositRequired'|'headcountClosed'|'customerMatch';id?:string;detail?:string;issues?:RentalIssue[]};
const read=(form:FormData,key:string)=>typeof form.get(key)==='string'?String(form.get(key)).trim():'';
export function rentalCents(value:string){if(!/^\d{1,6}(?:[.,]\d{1,2})?$/.test(value))return null;const [a,b='']=value.split(/[.,]/);return Number(a)*100+Number(b.padEnd(2,'0'));}
export const rentalTotal=(people:number,days:number,rate:number,meals:RentalMeal[])=>people*days*rate+meals.reduce((sum,m)=>sum+m.portions*m.unit_cents,0);
export async function rentalBookings(db:Database){return (await db.query<Rental>(`SELECT r.*,c.name AS customer_name,to_char(starts_at,'YYYY-MM-DD"T"HH24:MI') AS start,to_char(ends_at,'YYYY-MM-DD"T"HH24:MI') AS end,
 ARRAY(SELECT dorm_id FROM rental_room_reservation WHERE rental_id=r.id ORDER BY dorm_id) AS rooms FROM camp_rental r JOIN rental_customer c ON c.id=r.customer_id ORDER BY starts_at,r.name,r.id`)).rows;}
export async function rentalCustomers(db:Database){return (await db.query<RentalCustomer>('SELECT * FROM rental_customer WHERE in_directory ORDER BY name,id')).rows;}

// Caller supplies the transaction. All validation precedes changes, and the
// shared dorm locks serialize reservation changes across booking types.
export async function writeRental(tx:Database,form:FormData):Promise<RentalResult>{
 const operation=read(form,'operation'),id=read(form,'id'),actor=read(form,'actor'),reason=read(form,'reason');
 const issues=rentalProblems(form);if(issues.length)return {status:'invalid',issues};
 if(!rentalId.test(id)||!actor||actor.length>160||reason.length>1000)return {status:'invalid'};
 // Serialize directory creation and promotion before locking individual records.
 if(operation==='customer'||operation==='save'||operation==='state'&&read(form,'state')==='confirmed')await tx.query('SELECT pg_advisory_xact_lock(946,46)');
 const revision=integer(form.get('revision'),0,2147483646);
 if(revision===null)return {status:'invalid'};
 const deletionKind=operation==='customer'||operation==='deleteCustomer'?'customer':'rental';
 const deleted=(await tx.query('SELECT 1 FROM rental_deletion WHERE kind=$1 AND record_id=$2',[deletionKind,id])).rows.length>0;
 if(deleted)return {status:operation==='deleteRental'||operation==='deleteCustomer'?'deleted':'closed'};
 const history=async(detail:unknown,customer=false)=>tx.query('INSERT INTO rental_history(rental_id,customer_id,operation,recorded_by,reason,detail) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[customer?null:id,customer?id:null,operation,actor,reason,JSON.stringify(detail)]);
 if(operation==='customer'||operation==='deleteCustomer'){
  const old=(await tx.query<RentalCustomer>('SELECT * FROM rental_customer WHERE id=$1 FOR UPDATE',[id])).rows[0];
  if(!old&&(await tx.query("SELECT 1 FROM rental_deletion WHERE kind='customer' AND record_id=$1",[id])).rows.length)return {status:'closed'};
  if((old?.revision??0)!==revision)return {status:'stale'};
  if(operation==='deleteCustomer'){
   if(!old)return {status:'stale'};
   if(read(form,'confirmDelete')!=='yes')return {status:'confirmDelete'};
   if(!reason)return {status:'reason'};
   if(!await canDeleteRentalCustomer(tx,id))return {status:'protected'};
   await tx.query('DELETE FROM rental_history WHERE customer_id=$1',[id]);
   await tx.query('DELETE FROM rental_customer WHERE id=$1',[id]);
   await tx.query("INSERT INTO rental_deletion(kind,record_id,recorded_by,reason) VALUES('customer',$1,$2,$3)",[id,actor,reason]);
   return {status:'deleted'};
  }
  if(old&&!reason)return {status:'reason'};
  const values=['name','address','contact','phone','email'].map(k=>read(form,k));
  if(values.some(v=>!v)||values.some(v=>v.length>500)||values[0].length>160||!/^\S+@\S+\.\S+$/.test(values[4]))return {status:'invalid'};
  const saved=old?await tx.query('UPDATE rental_customer SET name=$2,address=$3,contact=$4,phone=$5,email=$6,revision=revision+1 WHERE id=$1 RETURNING id',[id,...values]):await tx.query('INSERT INTO rental_customer(id,name,address,contact,phone,email) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id',[id,...values]);
  if(!saved.rows.length)return {status:'stale'};
  await history({before:old??null,after:values},true);return {status:'saved',id};
 }
 if(operation==='save'&&revision===0){
  const customer=read(form,'customer');if(customer!=='new'&&!rentalId.test(customer))return {status:'invalid'};
  if(customer!=='new')await tx.query('SELECT id FROM rental_customer WHERE id=$1 FOR UPDATE',[customer]);
 }
 const old=(await tx.query<Rental>('SELECT * FROM camp_rental WHERE id=$1 FOR UPDATE',[id])).rows[0];
 if(!old&&(await tx.query("SELECT 1 FROM rental_deletion WHERE kind='rental' AND record_id=$1",[id])).rows.length)return {status:'closed'};
 if(operation==='payment'&&rentalId.test(read(form,'request'))){
  const prior=(await tx.query<{rental_id:string;amount_cents:string;method:string;reference:string;paid_on:string;recorded_by:string}>('SELECT rental_id,amount_cents,method,reference,paid_on::text,recorded_by FROM rental_payment WHERE request_id=$1',[read(form,'request')])).rows[0];
  if(prior)return {status:prior.rental_id===id&&Number(prior.amount_cents)===rentalCents(read(form,'amount'))&&prior.method===read(form,'method')&&prior.reference===read(form,'reference')&&prior.paid_on===read(form,'paidOn')&&prior.recorded_by===actor?'saved':'invalid',id};
 }
 if((old?.revision??0)!==revision)return {status:'stale'};
 if(!old&&operation!=='save')return {status:'invalid'};
 if(operation==='deleteRental'){
  if(read(form,'confirmDelete')!=='yes')return {status:'confirmDelete'};
  if(!reason)return {status:'reason'};
  if(!await canDeleteRental(tx,id))return {status:'protected'};
  const inquiry=(await tx.query<{request_id:string}>('SELECT request_id FROM rental_inquiry WHERE rental_id=$1',[id])).rows[0];
  await tx.query('DELETE FROM rental_inquiry_access WHERE rental_id=$1',[id]);
  await tx.query('DELETE FROM rental_inquiry WHERE rental_id=$1',[id]);
  await tx.query('DELETE FROM rental_room_reservation WHERE rental_id=$1',[id]);
  await tx.query('DELETE FROM rental_meal WHERE rental_id=$1',[id]);
  await tx.query('DELETE FROM rental_agreement WHERE rental_id=$1',[id]);
  await tx.query('DELETE FROM rental_history WHERE rental_id=$1',[id]);
  await tx.query('DELETE FROM camp_rental WHERE id=$1',[id]);
  await tx.query("INSERT INTO rental_deletion(kind,record_id,inquiry_request_id,recorded_by,reason) VALUES('rental',$1,$2,$3,$4)",[id,inquiry?.request_id??null,actor,reason]);
  return {status:'deleted'};
 }
 const paid=old?Number((await tx.query<{paid:string}>('SELECT COALESCE(sum(amount_cents),0)::text AS paid FROM rental_payment WHERE rental_id=$1 AND voided_at IS NULL',[id])).rows[0].paid):0;
 if(operation==='save'){
  if(old&&['completed','cancelled'].includes(old.state))return {status:'closed'};
  if(old&&!reason)return {status:'reason'};
  if(old?.state==='confirmed'&&read(form,'amend')!=='yes')return {status:'acceptance'};
  const creatingCustomer=read(form,'customer')==='new';
  const customer:RentalCustomer|undefined=creatingCustomer?{id:randomUUID(),revision:1,in_directory:true,name:read(form,'customerName'),address:read(form,'customerAddress'),contact:read(form,'customerContact'),phone:read(form,'customerPhone'),email:read(form,'customerEmail')}:(await tx.query<RentalCustomer>('SELECT * FROM rental_customer WHERE id=$1 FOR KEY SHARE',[rentalId.test(read(form,'customer'))?read(form,'customer'):null])).rows[0];
  if(customer?.in_directory===false&&old?.customer_id!==customer.id)return {status:'invalid'};
  if(creatingCustomer&&customer&&matchingRentalCustomers(await rentalCustomers(tx),customer.name,customer.email).length&&read(form,'distinctCustomer')!=='yes')return {status:'customerMatch'};
  if(read(form,'pricingMode')==='package'&&old){
   if(!form.has('discount'))form.set('discount',String((old.pricing?.discount_cents??0)/100));
   if(!form.has('discountReason'))form.set('discountReason',old.pricing?.discount_reason??'');
   if(!form.has('dayPasses'))form.set('dayPasses',JSON.stringify(old.day_passes??[]));
  }
  let pricing:RentalPricing|undefined;try{pricing=read(form,'pricingMode')==='package'?pricingFromForm(form):undefined;}catch(error){if(error instanceof RentalPricingError)return {status:'invalid',issues:[{field:error.field,code:error.code}]};throw error;}
  const name=read(form,'name'),start=read(form,'start'),end=read(form,'end'),people=integer(form.get('people'),1,10000),days=pricing?.days??integer(form.get('days'),1,366),rate=pricing?.rate??rentalCents(read(form,'rate')),turnover=integer(form.get('turnover'),0,10080);
  const services=read(form,'services'),terms=read(form,'terms');
  const lodging=form.has('lodging')?normalizeRentalLodging(JSON.parse(read(form,'lodging'))):old?.lodging??null;
  const serviceChoices=form.has('serviceChoices')?normalizeRentalServices(JSON.parse(read(form,'serviceChoices'))):old?old.service_choices??null:defaultRentalServices();
  const effective=new FormData();for(const [key,value]of form.entries())effective.append(key,value);if(lodging)effective.set('lodging',JSON.stringify(lodging));if(serviceChoices)effective.set('serviceChoices',JSON.stringify(serviceChoices));const optionIssues=rentalOptionsProblems(effective);if(optionIssues.length)return {status:'invalid',issues:optionIssues};
  if(!customer||!name||name.length>160||people===null||days===null||rate===null||turnover===null||services.length>4000||terms.length>8000||!validFacilityTime(start)||!validFacilityTime(end)||start>=end||Date.parse(end)-Date.parse(start)>366*86400000)return {status:'invalid'};
  let meals:RentalMeal[]=[];
  try{const input:unknown=JSON.parse(read(form,'meals')||'[]');if(!Array.isArray(input)||input.length>1098)throw Error();meals=input.map(m=>{if(!m||typeof m!=='object')throw Error();return {day:m.day,meal:m.meal,portions:m.portions,unit_cents:pricing?(m.charge_kind==='extra'?1000:0):m.unit_cents,notes:m.notes??'',needs:normalizeMealNeeds(m.needs),...(pricing?{charge_kind:m.charge_kind??'included'}:{})};});}catch{return {status:'invalid'};}
  if(pricing)meals=reconcileRentalMeals(meals,start,end,people,pricing.package==='overnight');
  if(meals.some(m=>!dateParts(m.day)||m.day<start.slice(0,10)||m.day>end.slice(0,10)||!['breakfast','lunch','dinner'].includes(m.meal)||!Number.isInteger(m.portions)||m.portions<1||m.portions>people||!Number.isInteger(m.unit_cents)||m.unit_cents<0||m.unit_cents>99999999||typeof m.notes!=='string'||m.notes.length>500)||new Set(meals.map(m=>m.day+m.meal)).size!==meals.length)return {status:'invalid'};
  const rooms=form.getAll('room').map(v=>integer(v,1,2147483647));
  if(rooms.some(r=>r===null)||new Set(rooms).size!==rooms.length||rooms.length>250)return {status:'invalid'};
  const previous=old?(await tx.query<{dorm_id:number}>('SELECT dorm_id FROM rental_room_reservation WHERE rental_id=$1',[id])).rows.map(r=>r.dorm_id):[];
  await lockFacilityRooms(tx,[...new Set([...previous,...rooms as number[]])]);
  const inventory=(await tx.query<{id:number;name:string;beds:number;active:boolean;room_kind:string}>(`SELECT d.id,b.name||' · '||d.name AS name,COALESCE(d.default_usable_beds,d.physical_beds) AS beds,d.active,d.room_kind FROM dorm d JOIN building b ON b.id=d.building_id WHERE d.id=ANY($1::integer[])`,[rooms])).rows;
  if(inventory.length!==rooms.length||inventory.some(r=>!r.active||r.room_kind!=='camper'))return {status:'invalid'};
  if(lodging?.overnight&&rooms.length){const beds=rentalGenderCapacity(lodging,inventory);if(beds.male<lodging.male||beds.female<lodging.female)return {status:'invalid',issues:[{field:'rooms',code:'cabinGenderCapacity'}]};}
  if(rooms.length&&inventory.reduce((sum,r)=>sum+r.beds,0)<people)return {status:'capacity'};
  if(old?.state==='confirmed'){const conflict=await roomConflict(tx,rooms as number[],start,end,turnover,null,true,null,id);if(conflict)return {status:'conflict',detail:conflict.room+' · '+conflict.booking};}
  if(old&&old.reserved_count!==people){const originalStart=(await tx.query<{day:string}>('SELECT starts_at::date::text AS day FROM camp_rental WHERE id=$1',[id])).rows[0].day;if(panamaDate()>originalStart)return {status:'headcountClosed'};}
  const total=pricing?.total??rentalTotal(people,days,rate,meals);if(!Number.isSafeInteger(total))return {status:'invalid'};
  const next=revision+1,snapshot:RentalSnapshot={customer,name,start,end,turnover,people,days,rate,total,services,terms,rooms:inventory.map(({id,name,beds})=>({id,name,beds})),meals,lodging,serviceChoices,dayPasses:pricing?.day_passes??old?.day_passes??[],paymentSchedule:rentalPaymentSchedule(total,start),...(pricing?{pricing,paymentAtQuote:rentalPaymentProgress(rentalPaymentSchedule(total,start),paid)}:{})};
  if(creatingCustomer){
   await tx.query('INSERT INTO rental_customer(id,name,address,contact,phone,email) VALUES($1,$2,$3,$4,$5,$6)',[customer.id,customer.name,customer.address,customer.contact,customer.phone,customer.email]);
   await tx.query("INSERT INTO rental_history(customer_id,operation,recorded_by,reason,detail) VALUES($1,'customerFromBooking',$2,$3,$4::jsonb)",[customer.id,actor,reason,JSON.stringify({rental:id,distinct:read(form,'distinctCustomer')==='yes'})]);
  }
  const saved=await tx.query(`INSERT INTO camp_rental(id,customer_id,name,starts_at,ends_at,turnover_minutes,reserved_count,billable_days,rate_cents,total_cents,services,terms,lodging,service_choices,pricing,day_passes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$15::jsonb,$16::jsonb,$17::jsonb,$18::jsonb)
   ON CONFLICT(id) DO UPDATE SET customer_id=excluded.customer_id,name=excluded.name,starts_at=excluded.starts_at,ends_at=excluded.ends_at,turnover_minutes=excluded.turnover_minutes,reserved_count=excluded.reserved_count,billable_days=excluded.billable_days,rate_cents=excluded.rate_cents,total_cents=excluded.total_cents,services=excluded.services,terms=excluded.terms,lodging=excluded.lodging,service_choices=excluded.service_choices,pricing=excluded.pricing,day_passes=excluded.day_passes,revision=$13,agreement_revision=$13,price_ready=true WHERE camp_rental.revision=$14 RETURNING id`,[id,customer.id,name,start,end,turnover,people,days,rate,total,services,terms,next,revision,lodging?JSON.stringify(lodging):null,serviceChoices?JSON.stringify(serviceChoices):null,pricing?JSON.stringify(pricing):null,JSON.stringify(pricing?.day_passes??old?.day_passes??[])]);
  if(!saved.rows.length)return {status:'stale'};
  await tx.query('DELETE FROM rental_room_reservation WHERE rental_id=$1',[id]);
  await tx.query('INSERT INTO rental_room_reservation(rental_id,dorm_id) SELECT $1,unnest($2::integer[])',[id,rooms]);
  await tx.query('DELETE FROM rental_meal WHERE rental_id=$1',[id]);
  for(const m of meals)await tx.query('INSERT INTO rental_meal(rental_id,day,meal,portions,unit_cents,notes,needs,charge_kind) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8)',[id,m.day,m.meal,m.portions,m.unit_cents,m.notes,m.needs?JSON.stringify(m.needs):null,m.charge_kind??'included']);
  await tx.query('INSERT INTO rental_agreement(rental_id,revision,snapshot,recorded_by) VALUES($1,$2,$3::jsonb,$4)',[id,next,JSON.stringify(snapshot),actor]);
  await history({revision:next,total});return {status:'saved',id};
 }
 const booking=old!;
 if(!booking.price_ready&&['payment','accept','state'].includes(operation)&&!(operation==='state'&&read(form,'state')==='cancelled'))return {status:'invalid'};
 const agreement=(await tx.query<{snapshot:RentalSnapshot;accepted_by:string|null}>('SELECT snapshot,accepted_by FROM rental_agreement WHERE rental_id=$1 AND revision=$2',[id,booking.agreement_revision])).rows[0];
 if(operation==='payment'){
  const amount=rentalCents(read(form,'amount')),method=read(form,'method'),reference=read(form,'reference'),day=read(form,'paidOn'),request=read(form,'request');
  if(booking.state==='cancelled')return {status:'closed'};
  if(amount===null||amount<=0||!rentalId.test(request)||!['cash','transfer','yappy','other'].includes(method)||!dateParts(day)||day>panamaDate()||reference.length>160||method!=='cash'&&!reference)return {status:'invalid'};
  if(paid+amount>Number(booking.total_cents))return {status:'overpayment'};
  const schedule=agreement.snapshot.paymentSchedule??rentalPaymentSchedule(Number(booking.total_cents),agreement.snapshot.start);
  await tx.query('INSERT INTO rental_payment(request_id,rental_id,amount_cents,method,reference,paid_on,recorded_by,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb)',[request,id,amount,method,reference,day,actor,JSON.stringify({agreement:agreement.snapshot,version:booking.agreement_revision,balance:Number(booking.total_cents)-paid-amount,paidToDate:paid+amount,paymentSchedule:schedule,paymentProgress:rentalPaymentProgress(schedule,paid+amount)})]);
 }else if(operation==='void'){
  if(read(form,'confirmChange')!=='yes')return {status:'invalid'};
  if(!reason)return {status:'reason'};
  if(!/^\d+$/.test(read(form,'payment')))return {status:'invalid'};
  const p=await tx.query('UPDATE rental_payment SET voided_at=CURRENT_TIMESTAMP,voided_by=$3,void_reason=$4 WHERE id=$1 AND rental_id=$2 AND voided_at IS NULL RETURNING id',[read(form,'payment'),id,actor,reason]);if(!p.rows.length)return {status:'stale'};
 }else if(operation==='accept'){
  const signer=read(form,'signer'),date=read(form,'acceptedOn');
  if(['completed','cancelled'].includes(booking.state))return {status:'closed'};
  if(!signer||signer.length>160||!dateParts(date)||date>panamaDate()||read(form,'verified')!=='yes')return {status:'invalid'};
  if(agreement.accepted_by)return {status:'stale'};
  await tx.query('UPDATE rental_agreement SET accepted_by=$3,accepted_on=$4 WHERE rental_id=$1 AND revision=$2',[id,booking.agreement_revision,signer,date]);
 }else if(operation==='markShared'){
  if(!booking.price_ready||!['quoted','confirmed'].includes(booking.state))return {status:'closed'};
  if(!reason)return {status:'reason'};
  if(read(form,'confirmChange')!=='yes')return {status:'invalid'};
 }else if(operation==='attendance'){
  const count=integer(form.get('actual'),0,10000);if(count===null||!reason)return {status:count===null?'invalid':'reason'};
  if(!['confirmed','completed'].includes(booking.state))return {status:'closed'};
  await tx.query('UPDATE camp_rental SET actual_count=$2 WHERE id=$1',[id,count]);
 }else if(operation==='state'){
  if(read(form,'confirmChange')!=='yes')return {status:'invalid'};
  const state=read(form,'state');if(!reason)return {status:'reason'};
  const allowed:Record<string,string[]>={inquiry:['quoted','cancelled'],quoted:['confirmed','cancelled'],confirmed:['completed','cancelled'],completed:[],cancelled:[]};
  if(!allowed[booking.state].includes(state))return {status:'invalid'};
  if(['confirmed','completed'].includes(state)&&!agreement.accepted_by)return {status:'acceptance'};
  if(state==='confirmed'){
   if(paid<Math.min(15000,Number(booking.total_cents)))return {status:'depositRequired'};
   const rooms=(await tx.query<{dorm_id:number}>('SELECT dorm_id FROM rental_room_reservation WHERE rental_id=$1',[id])).rows.map(r=>r.dorm_id);
   const locked=await lockFacilityRooms(tx,rooms);if(locked.some(r=>!r.active))return {status:'capacity'};
   const capacity=(await tx.query<{beds:number}>('SELECT COALESCE(sum(COALESCE(default_usable_beds,physical_beds)),0)::integer AS beds FROM dorm WHERE id=ANY($1::integer[])',[rooms])).rows[0].beds;
   if(booking.lodging?.overnight){const beds=(await tx.query<{id:number;beds:number}>('SELECT id,COALESCE(default_usable_beds,physical_beds) AS beds FROM dorm WHERE id=ANY($1::integer[])',[rooms])).rows,groupCapacity=rentalGenderCapacity(booking.lodging,beds);if(groupCapacity.male<booking.lodging.male||groupCapacity.female<booking.lodging.female)return {status:'invalid',issues:[{field:'rooms',code:'cabinGenderCapacity'}]};}
   if(rooms.length&&capacity<booking.reserved_count)return {status:'capacity'};
   const {rows:[times]}=await tx.query<{start:string;end:string}>(`SELECT to_char(starts_at,'YYYY-MM-DD"T"HH24:MI') AS start,to_char(ends_at,'YYYY-MM-DD"T"HH24:MI') AS end FROM camp_rental WHERE id=$1`,[id]);
   const conflict=await roomConflict(tx,rooms,times.start,times.end,booking.turnover_minutes,null,true,null,id);if(conflict)return {status:'conflict',detail:conflict.room+' · '+conflict.booking};
  }
  if(state==='confirmed'){
   const contact=(await tx.query<RentalCustomer>('SELECT * FROM rental_customer WHERE id=$1 FOR UPDATE',[booking.customer_id])).rows[0];
   if(contact.in_directory===false){
    if(matchingRentalCustomers(await rentalCustomers(tx),contact.name,contact.email,contact.id).length&&read(form,'distinctCustomer')!=='yes')return {status:'customerMatch'};
    await tx.query('UPDATE rental_customer SET in_directory=true,revision=revision+1 WHERE id=$1',[contact.id]);
    await tx.query("INSERT INTO rental_history(customer_id,operation,recorded_by,reason,detail) VALUES($1,'customerFromConfirmation',$2,$3,$4::jsonb)",[contact.id,actor,reason,JSON.stringify({rental:id,distinct:read(form,'distinctCustomer')==='yes'})]);
   }
  }
  await tx.query('UPDATE camp_rental SET state=$2 WHERE id=$1',[id,state]);
 }else return {status:'invalid'};
 await tx.query('UPDATE camp_rental SET revision=revision+1 WHERE id=$1',[id]);
 await history(Object.fromEntries([...form.entries()].filter(([key])=>!['locale'].includes(key))));
 return {status:'saved',id};
}
