import {dateParts,panamaDate} from './registration.ts';
export type RentalDayPass={id:string;addedOn:string;visitors:number};
export function parseDayPasses(value:unknown,today=panamaDate()):RentalDayPass[]|null{
 if(!Array.isArray(value)||value.length>366)return null;
 const seen=new Set<string>(),result:RentalDayPass[]=[];
 for(const row of value){
  if(!row||typeof row!=='object'||typeof row.id!=='string'||!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(row.id)||seen.has(row.id)||typeof row.addedOn!=='string'||!dateParts(row.addedOn)||row.addedOn>today||!Number.isInteger(row.visitors)||row.visitors<1||row.visitors>10000)return null;
  seen.add(row.id);result.push({id:row.id,addedOn:row.addedOn,visitors:row.visitors});
 }
 return result;
}
export function discountCents(value:string){
 if(!/^\d{1,9}(?:[.,]\d{1,2})?$/.test(value))return null;
 const [a,b='']=value.split(/[.,]/);return Number(a)*100+Number(b.padEnd(2,'0'));
}
