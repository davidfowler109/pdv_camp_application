'use server';
import {currentRole} from '../../lib/session';
import {getDatabase} from '../../lib/database';
import {facilityDateSummary,type FacilityDateItem} from '../../lib/facility-date-summary';
export async function checkFacilityDates(start:string,end:string,exclude:string,kind:'camp'|'event'|'visit'|'rental',wholeDays:boolean):Promise<{items?:FacilityDateItem[];error?:boolean}>{
 if(await currentRole()!=='leadership'||!['camp','event','visit','rental'].includes(kind)||typeof wholeDays!=='boolean')return {error:true};
 try{return {items:await facilityDateSummary(await getDatabase(),start,end,exclude,kind,wholeDays)};}catch{return {error:true};}
}
