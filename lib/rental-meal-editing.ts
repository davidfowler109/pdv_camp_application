import {mealSchedule} from './meal-schedule.ts';
import {emptyMealNeeds,type RentalMealNeeds} from './rental-meal-needs.ts';
import type {RentalMeal} from './camp-rentals.ts';
const slotKey=(m:{day:string;meal:string})=>m.day+':'+m.meal;
export function reconcileRentalMeals(meals:RentalMeal[],start:string,end:string,portions:number,overnight:boolean,needs?:RentalMealNeeds){
 const slots=overnight?mealSchedule(start,end):meals.filter(m=>m.charge_kind!=='extra').map(m=>({day:start.slice(0,10),meal:m.meal}));
 const keys=new Set(slots.map(slotKey)),existing=new Map(meals.map(m=>[slotKey(m),m]));
 const included=slots.map(slot=>{const old=existing.get(slotKey(slot))??(!overnight?meals.find(m=>m.charge_kind!=='extra'&&m.meal===slot.meal):undefined);return {...slot,portions:old?.portions??portions,unit_cents:0,notes:old?.notes??'',needs:old?.needs??(needs?structuredClone(needs):undefined),charge_kind:'included' as const};});
 const extras=meals.filter(m=>m.charge_kind==='extra'&&!keys.has(slotKey(m))).map(m=>({...m,unit_cents:1000,charge_kind:'extra' as const}));
 return [...included,...extras].sort((a,b)=>a.day.localeCompare(b.day)||['breakfast','lunch','dinner'].indexOf(a.meal)-['breakfast','lunch','dinner'].indexOf(b.meal));
}
export function initialCommonNeeds(meals:RentalMeal[]){
 const needs=meals[0]?.needs??emptyMealNeeds();
 return {needs:structuredClone(needs),shared:meals.every(m=>JSON.stringify(m.needs??emptyMealNeeds())===JSON.stringify(needs))};
}
export function suggestRentalMeals(meals:RentalMeal[],start:string,end:string,portions:number,needs?:RentalMealNeeds){
 const added=mealSchedule(start,end).filter(s=>!meals.some(m=>m.day===s.day&&m.meal===s.meal)).map(s=>({...s,portions,unit_cents:0,notes:'',needs:structuredClone(needs??emptyMealNeeds())}));
 return {meals:[...meals,...added],added:added.length};
}
export function matchRentalPortions(meals:RentalMeal[],portions:number){
 return {meals:meals.map(m=>({...m,portions,unit_cents:m.charge_kind==='extra'?1000:0})),changed:meals.filter(m=>m.portions!==portions).length};
}
