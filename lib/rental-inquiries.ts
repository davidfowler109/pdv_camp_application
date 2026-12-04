import {defaultRentalServices,normalizeRentalLodging,normalizeRentalServices,type RentalLodging,type RentalServiceChoices} from './rental-options.ts';
import {createHash,createHmac,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import type {Database} from './database.ts';
import {writeRental,type RentalSnapshot,type RentalResult} from './camp-rentals.ts';
import {inquiryProblems} from './rental-inquiry-validation.ts';
import {normalizeMealNeeds,type RentalMealNeeds} from './rental-meal-needs.ts';
export type InquiryResult=RentalResult&{path?:string;limited?:boolean};
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const read=(form:FormData,key:string)=>typeof form.get(key)==='string'?String(form.get(key)).trim():'';
export function issueInquiryForm(secret:string,now=Date.now()){
 if(secret.length<32)throw Error('Inquiry signing unavailable');
 const nonce=randomUUID(),expires=String(now+86400000),signature=createHmac('sha256',secret).update(nonce+':'+expires).digest('base64url');return {nonce,expires,signature};
}
function validForm(form:FormData,secret:string,now:number){
 const nonce=read(form,'nonce'),expires=read(form,'expires'),signature=read(form,'signature');
 if(secret.length<32||!/^[a-f0-9-]{36}$/.test(nonce)||!/^\d{13}$/.test(expires)||Number(expires)<now||Number(expires)>now+86400000)return false;
 const expected=createHmac('sha256',secret).update(nonce+':'+expires).digest('base64url');
 return signature.length===expected.length&&timingSafeEqual(Buffer.from(signature),Buffer.from(expected));
}
// Caller provides the transaction. Inquiry contacts stay out of the directory
// until Leadership confirms the booking; public input never updates an existing customer.
export async function submitRentalInquiry(tx:Database,form:FormData,secret:string,now=Date.now()):Promise<InquiryResult>{
 if(!validForm(form,secret,now)||read(form,'website'))return {status:'invalid'};
 const issues=inquiryProblems(form);if(issues.length)return {status:'invalid',issues};
 const data=Object.fromEntries(['organization','address','contact','phone','email','name','start','end','people','overnight','notes'].map(key=>[key,read(form,key)]));
 const meals=JSON.parse(read(form,'meals')||'[]').map((m:{day:string;meal:string;portions:number;notes?:string;needs?:RentalMealNeeds})=>({day:m.day,meal:m.meal,portions:m.portions,notes:m.notes??'',unit_cents:0,needs:normalizeMealNeeds(m.needs)}));
 const lodging=form.has('lodging')?normalizeRentalLodging(JSON.parse(read(form,'lodging'))):data.overnight==='no'?{overnight:false,male:0,female:0,roomGroups:{}}:null,serviceChoices=form.has('serviceChoices')?normalizeRentalServices(JSON.parse(read(form,'serviceChoices'))):defaultRentalServices();
 const original={...data,meals,lodging,serviceChoices,consent:true,notice:'rental-inquiry-pilot-1'},payloadHash=hash(JSON.stringify(original));
 const nonce=read(form,'nonce'),access=createHmac('sha256',secret).update('rental-inquiry-access:'+nonce).digest('base64url'),path='/rentals/inquiry/'+access;
 // Serialize matching submissions without retaining an IP address. Limit each
 // contact email to five fresh requests per hour; a retry is not a new request.
 const bucket=hash(data.email.toLowerCase()+':'+Math.floor(now/3600000));
 await tx.query('INSERT INTO rental_inquiry_limit(bucket,attempts,expires_at) VALUES($1,1,$2) ON CONFLICT(bucket) DO NOTHING',[bucket,new Date(now+3600000)]);
 await tx.query('SELECT bucket FROM rental_inquiry_limit WHERE bucket=$1 FOR UPDATE',[bucket]);
 const prior=(await tx.query<{rental_id:string;payload_hash:string}>('SELECT rental_id,payload_hash FROM rental_inquiry WHERE request_id=$1',[nonce])).rows[0];
 if(prior)return prior.payload_hash===payloadHash?{status:'saved',id:prior.rental_id,path}:{status:'invalid'};
 if((await tx.query('SELECT 1 FROM rental_deletion WHERE inquiry_request_id=$1',[nonce])).rows.length)return {status:'closed'};
 const count=(await tx.query<{count:number}>('SELECT count(*)::integer AS count FROM rental_inquiry WHERE lower(original_request->>\'email\')=$1 AND submitted_at>$2',[data.email.toLowerCase(),new Date(now-3600000)])).rows[0].count;
 if(count>=5)return {status:'invalid',limited:true};
 const customer=randomUUID(),rental=randomUUID();
 const customerForm=new FormData();for(const [key,value]of Object.entries({operation:'customer',id:customer,revision:'0',actor:'Public rental inquiry',name:data.organization,address:data.address,contact:data.contact,phone:data.phone,email:data.email}))customerForm.set(key,value);
 const customerResult=await writeRental(tx,customerForm);if(customerResult.status!=='saved')throw Error('Customer creation failed');
 const bookingForm=new FormData();for(const [key,value]of Object.entries({operation:'save',id:rental,revision:'0',actor:'Public rental inquiry',customer,name:data.name,start:data.start,end:data.end,people:data.people,days:'1',rate:'0',turnover:'0',services:'',terms:'',meals:JSON.stringify(meals)}))bookingForm.set(key,value);
 if(lodging)bookingForm.set('lodging',JSON.stringify(lodging));if(serviceChoices)bookingForm.set('serviceChoices',JSON.stringify(serviceChoices));
 const saved=await writeRental(tx,bookingForm);if(saved.status!=='saved')throw Error('Inquiry creation failed');
 await tx.query('UPDATE rental_customer SET in_directory=false WHERE id=$1',[customer]);
 await tx.query('UPDATE camp_rental SET price_ready=false WHERE id=$1',[rental]);
 await tx.query(`UPDATE rental_agreement SET snapshot=snapshot||' {"priced":false}'::jsonb WHERE rental_id=$1`,[rental]);
 await tx.query('INSERT INTO rental_inquiry(rental_id,request_id,payload_hash,original_request,created_customer_id) VALUES($1,$2,$3,$4::jsonb,$5)',[rental,nonce,payloadHash,JSON.stringify(original),customer]);
 await tx.query('INSERT INTO rental_inquiry_access(token_hash,rental_id,expires_at) VALUES($1,$2,$3)',[hash(access),rental,new Date(now+180*86400000)]);
 return {status:'saved',id:rental,path};
}
export async function publicRentalInquiry(db:Database,token:string,now=Date.now()){
 if(!/^[a-zA-Z0-9_-]{43}$/.test(token))return null;
 const row=(await db.query<{id:string;state:string;agreement_revision:number;price_ready:boolean;original_request:Record<string,unknown>;published_revision:number|null;snapshot:RentalSnapshot|null}>(`SELECT r.id,r.state,r.agreement_revision,r.price_ready,i.original_request,i.published_revision,a.snapshot
  FROM rental_inquiry_access x JOIN rental_inquiry i ON i.rental_id=x.rental_id JOIN camp_rental r ON r.id=i.rental_id
  LEFT JOIN rental_agreement a ON a.rental_id=r.id AND a.revision=i.published_revision
  WHERE x.token_hash=$1 AND x.expires_at>$2`,[hash(token),new Date(now)])).rows[0];
 if(!row)return null;
 // Deliberately exclude staff notes, history, payments and customer contacts.
 const s=row.snapshot,quote=s&&row.price_ready&&row.published_revision===row.agreement_revision&&['quoted','confirmed','completed'].includes(row.state)?{version:row.published_revision,name:s.name,start:s.start,end:s.end,people:s.people,days:s.days,rate:s.rate,total:s.total,services:s.services,terms:s.terms,paymentSchedule:s.paymentSchedule,pricing:s.pricing,paymentAtQuote:s.paymentAtQuote,lodging:s.lodging,serviceChoices:s.serviceChoices,cabinGroups:s.rooms.map(r=>({name:r.name,group:s.lodging?.roomGroups[r.id]??null})),rooms:s.rooms.map(r=>r.name),meals:s.meals.map(({day,meal,portions,unit_cents,needs})=>({day,meal,portions,unit_cents,needs}))}:null;
 return {id:row.id,state:row.state,request:row.original_request,quote};
}
export async function shareRentalQuote(tx:Database,id:string,revision:number,actor:string):Promise<InquiryResult>{
 if(!/^[a-f0-9-]{36}$/.test(id)||!Number.isInteger(revision)||!actor.trim()||actor.length>160)return {status:'invalid'};
 const r=(await tx.query<{revision:number;agreement_revision:number;price_ready:boolean;state:string}>('SELECT revision,agreement_revision,price_ready,state FROM camp_rental WHERE id=$1 FOR UPDATE',[id])).rows[0];
 if(!r)return {status:'invalid'};if(r.revision!==revision)return {status:'stale'};
 if(!r.price_ready||!['quoted','confirmed','completed'].includes(r.state))return {status:'invalid'};
 const updated=await tx.query('UPDATE rental_inquiry SET published_revision=$2,published_at=CURRENT_TIMESTAMP WHERE rental_id=$1 RETURNING rental_id',[id,r.agreement_revision]);
 if(!updated.rows.length)return {status:'invalid'};
 const token=randomBytes(32).toString('base64url');await tx.query("INSERT INTO rental_inquiry_access(token_hash,rental_id,expires_at) VALUES($1,$2,CURRENT_TIMESTAMP+interval '180 days')",[hash(token),id]);
 await tx.query("INSERT INTO rental_history(rental_id,operation,recorded_by,reason,detail) VALUES($1,'publishQuote',$2,'Share quote with organization',$3::jsonb)",[id,actor,JSON.stringify({agreementRevision:r.agreement_revision})]);
 return {status:'saved',id,path:'/rentals/inquiry/'+token};
}
