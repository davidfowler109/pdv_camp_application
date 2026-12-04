import type {RentalIssue} from './rental-validation.ts';
export type MealNeedsAnswer=''|'none'|'yes'|'unknown';
export type MealNeedsGroup={food:string;diet:string;portions:number};
export type RentalMealNeeds={food:MealNeedsAnswer;diet:MealNeedsAnswer;groups:MealNeedsGroup[]};
export const emptyMealNeeds=():RentalMealNeeds=>({food:'',diet:'',groups:[]});
export function mealNeedsProblems(value:unknown,total:number,prefix:string):RentalIssue[]{
 // Older meals remain explicitly unrecorded, never inferred as having no needs.
 if(value===undefined||value===null)return [];
 const issues:RentalIssue[]=[],add=(field:string,code:RentalIssue['code']='invalidField')=>issues.push({field:prefix+field,code});
 if(typeof value!=='object'||Array.isArray(value)){add('');return issues;}
 const n=value as RentalMealNeeds;
 for(const key of ['food','diet'] as const)if(!['none','yes','unknown'].includes(n[key]))add('.'+key,!n[key]?'requiredField':'invalidField');
 if(!Array.isArray(n.groups)||n.groups.length>50){add('.groups');return issues;}
 let special=0;const seen=new Set<string>();
 n.groups.forEach((g,i)=>{
  const p='.groups.'+i;
  if(!g||typeof g!=='object'){add(p);return;}
  for(const key of ['food','diet'] as const){if(typeof g[key]!=='string'||g[key].length>120)add(p+'.'+key);else if(g[key].trim()&&n[key]!=='yes')add(p+'.'+key);}
  if(typeof g.food==='string'&&typeof g.diet==='string'){
   if(!g.food.trim()&&!g.diet.trim())add(p+'.'+(n.food==='yes'?'food':'diet'),'requiredField');
   const key=g.food.trim().toLowerCase()+'\u0000'+g.diet.trim().toLowerCase();if(seen.has(key))add(p+'.portions','duplicatePreparation');seen.add(key);
  }
  if(!Number.isInteger(g.portions)||g.portions<1||g.portions>total)add(p+'.portions','specialWithinMeal');else special+=g.portions;
 });
 if(special>total)add('.groups','specialWithinMeal');
 for(const key of ['food','diet'] as const)if(n[key]==='yes'&&!n.groups.some(g=>g&&typeof g[key]==='string'&&g[key].trim()))add('.'+key,'needsDetails');
 return issues;
}
export function normalizeMealNeeds(n:RentalMealNeeds|null|undefined):RentalMealNeeds|undefined{
 return n?{food:n.food,diet:n.diet,groups:n.groups.map(g=>({food:g.food.trim(),diet:g.diet.trim(),portions:g.portions}))}:undefined;
}
export function mealNeedsCounts(total:number,n?:RentalMealNeeds|null){
 const groups=n?.groups??[],special=groups.reduce((sum,g)=>sum+g.portions,0);
 const known=Boolean(n&&['none','yes'].includes(n.food)&&['none','yes'].includes(n.diet));
 return {groups,special,standard:known?total-special:null,review:!known};
}
export function aggregateRentalNeeds(rows:{day:string;meal:string;portions:number;state:string;needs?:RentalMealNeeds|null}[]){
 const totals=new Map<string,{day:string;meal:string;food:string;diet:string;standard:boolean;confirmed:number;tentative:number}>();
 for(const row of rows){const c=mealNeedsCounts(row.portions,row.needs),groups=[...c.groups.map(g=>({...g,standard:false})),...(c.standard&&c.standard>0?[{food:'',diet:'',portions:c.standard,standard:true}]:[])];
  for(const g of groups){const key=JSON.stringify([row.day,row.meal,g.standard,g.food.toLowerCase(),g.diet.toLowerCase()]);let entry=totals.get(key);if(!entry){entry={day:row.day,meal:row.meal,food:g.food,diet:g.diet,standard:g.standard,confirmed:0,tentative:0};totals.set(key,entry);}entry[['confirmed','completed'].includes(row.state)?'confirmed':'tentative']+=g.portions;}
 }
 return [...totals.values()];
}
