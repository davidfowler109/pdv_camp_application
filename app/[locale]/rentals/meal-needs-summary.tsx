import type {RentalMealNeeds} from '../../../lib/rental-meal-needs';
import {mealNeedsCounts} from '../../../lib/rental-meal-needs';
import {rentalText,type RentalWord} from '../../../lib/camp-rental-copy';
export function MealNeedsSummary({locale,needs,portions}:{locale:'en'|'es';needs?:RentalMealNeeds|null;portions:number}){
 const t=(key:RentalWord)=>rentalText(locale,key),c=mealNeedsCounts(portions,needs);
 const answer=(key:'food'|'diet')=>!needs?.[key]?t('notRecorded'):needs[key]==='none'?t('noneNeeds'):needs[key]==='unknown'?t('unknownNeeds'):t('yesRecorded');
 return <div className="meal-needs-summary"><p><strong>{t('foodAllergies')}:</strong> {answer('food')}<br/><strong>{t('dietaryRequirements')}:</strong> {answer('diet')}</p>
  {c.groups.length>0&&<ul>{c.groups.map((g,i)=><li key={i}>{g.portions} · {g.food&&<>{t('foodAllergies')}: {g.food}</>}{g.food&&g.diet?' · ':''}{g.diet&&<>{t('dietaryRequirements')}: {g.diet}</>}</li>)}</ul>}
  {c.standard!==null?<p>{t('specialPortions')}: {c.special} · {t('standardPortions')}: {c.standard}</p>:<p className="badge warn">{t('needsReview')}</p>}
 </div>;
}
