'use client';
import {rentalText,type RentalWord} from '../../../lib/camp-rental-copy';
import {emptyMealNeeds,mealNeedsCounts,type MealNeedsAnswer,type RentalMealNeeds} from '../../../lib/rental-meal-needs';
export function MealNeedsEditor({locale,index,portions,needs,onChange}:{locale:'en'|'es';index:number;portions:number;needs?:RentalMealNeeds|null;onChange:(needs:RentalMealNeeds)=>void}){
 const n=needs??emptyMealNeeds(),t=(key:RentalWord)=>rentalText(locale,key),prefix='meals.'+index+'.needs',counts=mealNeedsCounts(portions,n);
 function answer(kind:'food'|'diet',value:MealNeedsAnswer){
  let groups=n.groups.map(g=>value==='yes'?g:{...g,[kind]:''}).filter(g=>g.food.trim()||g.diet.trim());
  if(value==='yes'&&!groups.length)groups=[{food:'',diet:'',portions:1}];
  onChange({...n,[kind]:value,groups});
 }
 return <fieldset className="rental-meal-needs" data-rental-field={prefix}><legend>{t('specialGroups')}</legend><p>{t('needsHelp')}</p><div className="grid">
  {(['food','diet'] as const).map(key=><label key={key}>{t(key==='food'?'foodAllergies':'dietaryRequirements')} *<select data-rental-field={prefix+'.'+key} required value={n[key]} onChange={e=>answer(key,e.target.value as MealNeedsAnswer)}><option value="">—</option><option value="none">{t('noneNeeds')}</option><option value="yes">{t('yesNeeds')}</option><option value="unknown">{t('unknownNeeds')}</option></select></label>)}
 </div><div data-rental-field={prefix+'.groups'} tabIndex={-1}>{n.groups.map((g,i)=><div className="card" key={i}><div className="grid">
  {(['food','diet'] as const).filter(key=>n[key]==='yes').map(key=><label key={key}>{t(key==='food'?'foodAllergies':'dietaryRequirements')}<input data-rental-field={prefix+'.groups.'+i+'.'+key} maxLength={120} value={g[key]} placeholder={t(key==='food'?'foodExample':'dietExample')} onChange={e=>{const value=e.target.value;onChange({...n,groups:n.groups.map((row,j)=>i===j?{...row,[key]:value}:row)});}}/></label>)}
  <label>{t('preparationCount')} *<input data-rental-field={prefix+'.groups.'+i+'.portions'} required type="number" min={1} max={portions||1} value={g.portions||''} onChange={e=>{const value=Number(e.target.value);onChange({...n,groups:n.groups.map((row,j)=>i===j?{...row,portions:value}:row)});}}/></label>
 </div><button type="button" className="secondary" onClick={()=>onChange({...n,groups:n.groups.filter((_,j)=>j!==i)})}>{t('removePreparation')}</button></div>)}</div>
 {(n.food==='yes'||n.diet==='yes')&&<button className="secondary" type="button" disabled={n.groups.length>=50} onClick={()=>onChange({...n,groups:[...n.groups,{food:'',diet:'',portions:1}]})}>{t('addPreparation')}</button>}
 {counts.review?<p>{t('needsReview')}</p>:<p>{t('specialPortions')}: {counts.special} · {t('standardPortions')}: {counts.standard}</p>}
 </fieldset>;
}
