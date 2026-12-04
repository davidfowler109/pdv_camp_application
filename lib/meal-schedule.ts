import {dateParts} from './registration.ts';
export const mealTypes=['breakfast','lunch','dinner'] as const;
export type MealType=typeof mealTypes[number];
export type MealSlot={day:string;meal:MealType};
export function mealSchedule(start:string,end:string,camp=false):MealSlot[]{
 const first=start.slice(0,10),last=end.slice(0,10);
 if(!dateParts(first)||!dateParts(last)||last<first)return [];
 const span=(Date.parse(last)-Date.parse(first))/86400000;if(span>366)return [];
 // A day visit always needs explicit meal choices.
 if(first===last)return [];
 const arrival=camp?'10:00':start.slice(11,16),departure=camp?'10:00':end.slice(11,16);
 if(!/^\d{2}:\d{2}$/.test(arrival)||!/^\d{2}:\d{2}$/.test(departure))return [];
 const cutoffs=['10:00','14:00','20:00'];const result:MealSlot[]=[];
 for(let ms=Date.parse(first);ms<=Date.parse(last);ms+=86400000){const day=new Date(ms).toISOString().slice(0,10);
  mealTypes.forEach((meal,i)=>{if((day!==first||arrival<cutoffs[i])&&(day!==last||departure>=cutoffs[i]))result.push({day,meal});});
 }
 return result;
}
