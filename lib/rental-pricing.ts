import {parseDayPasses,discountCents,type RentalDayPass} from './rental-quote-adjustments.ts';
import {reconcileRentalMeals} from './rental-meal-editing.ts';
import type {RentalMeal} from './camp-rentals.ts';
import {dateParts} from './registration.ts';
import type {RentalServiceChoices} from './rental-options.ts';
export type PriceOptions={privateGuests:number;slideWeeks?:number};
export type PriceLine={kind:'overnight'|'day'|'cleaning'|'bonfire'|'privateRoom'|'slideClimbing'|'extraMeal'|'dayPass'|'discount';quantity:number;unit:number;total:number;included?:boolean;day?:string;meal?:RentalMeal['meal']};
export type RentalPricing={version:1|2|3;package:'overnight'|'day';people:number;nights:number;calendarDays:number;rate:number;days:number;options:PriceOptions;lines:PriceLine[];total:number;noRefunds:true;gross_total?:number;discount_cents?:number;discount_reason?:string;day_passes?:RentalDayPass[]};
type PricingCode='minimumRental'|'dayPackage'|'overnightPackage'|'privateOccupancy'|'slideWeeks'|'requiredField'|'invalidField'|'discountTotal'|'discountReason'|'dayPassesInvalid';
export class RentalPricingError extends Error{field:string;code:PricingCode;constructor(field:string,code:PricingCode){super(code);this.field=field;this.code=code;}}
export function packagePricing({people,start,end,overnight,services,options,meals=[],dayPasses=[],discount=0,discountReason=''}:{people:number;start:string;end:string;overnight:boolean;services:RentalServiceChoices;options:PriceOptions;meals?:RentalMeal[];dayPasses?:RentalDayPass[];discount?:number;discountReason?:string}):RentalPricing{
 if(!Number.isInteger(people)||people<1||people>10000)throw new RentalPricingError('people','invalidField');
 if(overnight&&people<50)throw new RentalPricingError('people','minimumRental');
 const first=start.slice(0,10),last=end.slice(0,10);if(!dateParts(first)||!dateParts(last)||end<=start)throw new RentalPricingError('end','dayPackage');
 const nights=(Date.parse(last)-Date.parse(first))/86400000,calendarDays=nights+1;
 if(nights>366)throw new RentalPricingError('end','overnightPackage');
 if(overnight&&nights<1)throw new RentalPricingError('end','overnightPackage');
 if(!overnight&&nights!==0)throw new RentalPricingError('end','dayPackage');
 if(services.privateRoom&&(!overnight||!Number.isInteger(options.privateGuests)||options.privateGuests<1||options.privateGuests>4))throw new RentalPricingError('privateGuests','privateOccupancy');
 const rate=overnight?(people<=75?3500:people<=100?3200:3000):2000,days=overnight?nights:1;
 const lines:PriceLine[]=[{kind:overnight?'overnight':'day',quantity:people*days,unit:rate,total:people*days*rate}];
 lines.push({kind:'cleaning',quantity:calendarDays,unit:0,total:overnight?15000+(calendarDays-1)*5000:0,included:!overnight});
 if(services.bonfire)lines.push({kind:'bonfire',quantity:1,unit:5000,total:5000});
 if(services.privateRoom)lines.push({kind:'privateRoom',quantity:nights,unit:5000,total:nights*5000});
 if(services.slideClimbing)lines.push({kind:'slideClimbing',quantity:1,unit:5000,total:5000});
 if(!parseDayPasses(dayPasses))throw new RentalPricingError('dayPasses','dayPassesInvalid');
 if(meals.some(m=>m.charge_kind==='extra'&&(!Number.isInteger(m.portions)||m.portions<1||m.portions>people||!dateParts(m.day)||m.day<first||m.day>last||!['breakfast','lunch','dinner'].includes(m.meal))))throw new RentalPricingError('meals','invalidField');
 for(const meal of meals.filter(m=>m.charge_kind==='extra'))lines.push({kind:'extraMeal',quantity:meal.portions,unit:1000,total:meal.portions*1000,day:meal.day,meal:meal.meal});
 for(const pass of dayPasses)lines.push({kind:'dayPass',quantity:pass.visitors,unit:2000,total:pass.visitors*2000,day:pass.addedOn});
 const gross=lines.reduce((sum,line)=>sum+line.total,0);
 if(!Number.isSafeInteger(discount)||discount<0||discount>gross)throw new RentalPricingError('discount','discountTotal');
 if(discount>0&&!discountReason.trim())throw new RentalPricingError('discountReason','discountReason');
 if(discountReason.length>500)throw new RentalPricingError('discountReason','invalidField');
 if(discount>0)lines.push({kind:'discount',quantity:1,unit:-discount,total:-discount});
 return {version:3,gross_total:gross,discount_cents:discount,discount_reason:discountReason.trim(),day_passes:dayPasses,package:overnight?'overnight':'day',people,nights,calendarDays,rate,days,options:{privateGuests:services.privateRoom?options.privateGuests:0,slideWeeks:1},lines,total:lines.reduce((s,l)=>s+l.total,0),noRefunds:true};
}

export function pricingFromForm(form:FormData){
 let lodging,services;try{lodging=JSON.parse(String(form.get('lodging')));services=JSON.parse(String(form.get('serviceChoices')));}catch{throw new RentalPricingError('lodging.overnight','requiredField');}
 if(!lodging||typeof lodging.overnight!=='boolean'||!services)throw new RentalPricingError('lodging.overnight','requiredField');
 let meals:RentalMeal[],passes:RentalDayPass[]|null;
 try{meals=JSON.parse(String(form.get('meals')??'[]'));passes=parseDayPasses(JSON.parse(String(form.get('dayPasses')??'[]')));}catch{throw new RentalPricingError('dayPasses','dayPassesInvalid');}
 if(!Array.isArray(meals))throw new RentalPricingError('meals','invalidField');
 if(!passes)throw new RentalPricingError('dayPasses','dayPassesInvalid');
 const discount=discountCents(String(form.get('discount')??'0').trim()||'0');
 if(discount===null)throw new RentalPricingError('discount','invalidField');
 const start=String(form.get('start')??''),end=String(form.get('end')??''),people=Number(form.get('people'));
 if(meals.some(m=>!m||typeof m!=='object'||!['included','extra',undefined].includes(m.charge_kind)))throw new RentalPricingError('meals','invalidField');
 const canonical=reconcileRentalMeals(meals,start,end,people,lodging.overnight);
 return packagePricing({people,start,end,overnight:lodging.overnight,services,options:{privateGuests:Number(form.get('privateGuests')??0),slideWeeks:1},meals:canonical,dayPasses:passes,discount,discountReason:String(form.get('discountReason')??'').trim()});
}
