import type {Database} from './database';
import {facilityBookings,type FacilityBooking} from './facility-bookings.ts';
import {dateParts} from './registration.ts';
import {validFacilityTime} from './facilities.ts';
export type FacilityDateItem=FacilityBooking & {tentative?:boolean};
export async function facilityDateSummary(db:Database,start:string,end:string,exclude:string,kind:FacilityBooking['kind']='rental',wholeDays=false):Promise<FacilityDateItem[]>{
 if(wholeDays){
  if(!dateParts(start)||!dateParts(end)||end<start)throw new Error('dates');
  start+='T00:00';end=new Date(Date.parse(end+'T00:00:00Z')+86400000).toISOString().slice(0,10)+'T00:00';
 }
 if(!validFacilityTime(start)||!validFacilityTime(end)||end<=start)throw new Error('dates');
 const booked=await facilityBookings(db);
 const tentative=(await db.query<FacilityDateItem>(`SELECT id::text,'rental' AS kind,name,to_char(starts_at,'YYYY-MM-DD"T"HH24:MI') AS start,
 to_char(ends_at,'YYYY-MM-DD"T"HH24:MI') AS end,to_char(ends_at,'YYYY-MM-DD"T"HH24:MI') AS blocked_until,
 ARRAY[]::text[] AS rooms,true AS tentative FROM camp_rental WHERE state IN ('inquiry','quoted')`)).rows;
 // Date-only camp boundaries represent midnight; normalize before comparing with timed rentals.
 const time=(value:string)=>value.length===10?value+'T00:00':value;
 return [...booked,...tentative].filter(item=>!(item.kind===kind&&item.id===exclude)&&time(item.start)<end&&time(item.blocked_until)>start)
  .sort((a,b)=>a.start.localeCompare(b.start)||a.name.localeCompare(b.name));
}
