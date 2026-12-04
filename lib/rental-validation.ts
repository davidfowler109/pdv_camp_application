import {reconcileRentalMeals} from './rental-meal-editing.ts';
import {pricingFromForm,RentalPricingError} from './rental-pricing.ts';
import {rentalOptionsProblems} from './rental-options.ts';
import {validFacilityTime} from './facilities.ts';
import {dateParts} from './registration.ts';
import {mealNeedsProblems} from './rental-meal-needs.ts';
export type RentalIssue={field:string;code:'requiredField'|'invalidField'|'departureAfterArrival'|'mealInDates'|'mealWithinCount'|'duplicateMeal'|'specialWithinMeal'|'duplicatePreparation'|'needsDetails'|'lodgingTotal'|'dayNoDorms'|'requiredServices'|'cabinGenderCapacity'|'minimumRental'|'dayPackage'|'overnightPackage'|'privateOccupancy'|'slideWeeks'|'includedDayMeal'|'discountTotal'|'discountReason'|'dayPassesInvalid'};
export function rentalProblems(form:FormData):RentalIssue[]{
 const issues:RentalIssue[]=[],read=(key:string)=>typeof form.get(key)==='string'?String(form.get(key)).trim():'';
 const add=(field:string,code:RentalIssue['code']='invalidField')=>issues.push({field,code});
 const required=(key:string)=>{if(!read(key))add(key,'requiredField');};
 const whole=(key:string,min:number,max:number)=>{const v=read(key);if(!v)add(key,'requiredField');else if(!/^\d+$/.test(v)||Number(v)<min||Number(v)>max)add(key);};
 const money=(key:string)=>{const v=read(key);if(!v)add(key,'requiredField');else if(!/^\d{1,6}(?:[.,]\d{1,2})?$/.test(v))add(key);};
 required('actor');if(read('actor').length>160)add('actor');
 const operation=read('operation');
 if(operation==='customer'){
  for(const key of ['name','address','contact','phone','email'])required(key);
  if(read('email')&&!/^\S+@\S+\.\S+$/.test(read('email')))add('email');
 }
 if(operation==='save'){
  issues.push(...rentalOptionsProblems(form));
  required('customer');if(read('customer')==='new'){for(const key of ['customerName','customerAddress','customerContact','customerPhone','customerEmail']){required(key);if(read(key).length>(key==='customerName'?160:500))add(key);}if(read('customerEmail')&&!/^\S+@\S+\.\S+$/.test(read('customerEmail')))add('customerEmail');}required('name');whole('people',1,10000);if(read('pricingMode')!=='package'){whole('days',1,366);money('rate');}whole('turnover',0,10080);
  if(read('pricingMode')==='package')try{const pricing=pricingFromForm(form);if(pricing.package==='day'){const meals=JSON.parse(read('meals')||'[]');if(!Array.isArray(meals)||meals.filter((m:{charge_kind?:string})=>m.charge_kind!=='extra').length!==1||meals.find((m:{charge_kind?:string})=>m.charge_kind!=='extra')?.portions!==pricing.people)add('meals','includedDayMeal');}}catch(error){if(error instanceof RentalPricingError)add(error.field,error.code);else add('meals');}
  for(const key of ['start','end']){if(!read(key))add(key,'requiredField');else if(!validFacilityTime(read(key)))add(key);}
  if(validFacilityTime(read('start'))&&validFacilityTime(read('end'))&&read('end')<=read('start'))add('end','departureAfterArrival');
  try{
   let meals=JSON.parse(read('meals')||'[]');if(!Array.isArray(meals)||meals.length>1098)throw Error();
   if(read('pricingMode')==='package'){
    const seenInput=new Set<string>();for(const m of meals){if(!m||typeof m!=='object'||!['included','extra',undefined].includes(m.charge_kind)||typeof m.day!=='string'||!dateParts(m.day)||!['breakfast','lunch','dinner'].includes(m.meal))throw Error();const key=m.day+':'+m.meal;if(seenInput.has(key)){add('meals','duplicateMeal');}seenInput.add(key);}
    const lodging=JSON.parse(read('lodging'));meals=reconcileRentalMeals(meals,read('start'),read('end'),Number(read('people')),lodging?.overnight===true);
   }
   const seen=new Set<string>();
   meals.forEach((m:any,i:number)=>{
    const key='meals.'+i+'.';if(!m||typeof m!=='object'){add('meals');return;}
    if(typeof m.day!=='string'||!dateParts(m.day))add(key+'day',!m.day?'requiredField':'invalidField');
    else if(m.day<read('start').slice(0,10)||m.day>read('end').slice(0,10))add(key+'day','mealInDates');
    if(!['breakfast','lunch','dinner'].includes(m.meal))add(key+'meal');
    if(!Number.isInteger(m.portions)||m.portions<1)add(key+'portions');else if(m.portions>Number(read('people')))add(key+'portions','mealWithinCount');
    if(!Number.isInteger(m.unit_cents)||m.unit_cents<0||m.unit_cents>99999999)add(key+'unit_cents');
    if(typeof m.notes!=='string'&&m.notes!==undefined||typeof m.notes==='string'&&m.notes.length>500)add(key+'notes');
    issues.push(...mealNeedsProblems(m.needs,m.portions,key+'needs'));
    const pair=m.day+':'+m.meal;if(seen.has(pair))add(key+'meal','duplicateMeal');seen.add(pair);
   });
  }catch{add('meals');}
 }
 if(operation==='payment'){money('amount');required('paidOn');if(read('method')!=='cash')required('reference');}
 if(operation==='accept'){required('signer');required('acceptedOn');required('verified');}
 if(operation==='attendance')whole('actual',0,10000);
 return issues;
}
