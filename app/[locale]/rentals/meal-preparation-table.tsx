import {aggregateRentalNeeds,mealNeedsCounts,type RentalMealNeeds} from '../../../lib/rental-meal-needs';
import {rentalText,type RentalWord} from '../../../lib/camp-rental-copy';
export function MealPreparationTable({locale,rows}:{locale:'en'|'es';rows:{day:string;meal:'breakfast'|'lunch'|'dinner';name:string;state:string;portions:number;needs?:RentalMealNeeds|null}[]}){
 const t=(key:RentalWord)=>rentalText(locale,key),totals=aggregateRentalNeeds(rows),review=rows.filter(r=>mealNeedsCounts(r.portions,r.needs).review);
 return <section><h3>{t('needsBreakdown')}</h3><p>{t('needsHelp')}</p>{totals.length>0&&<table className="roster-table"><thead><tr><th>{t('day')}</th><th>{t('meal')}</th><th>{t('foodAllergies')}</th><th>{t('dietaryRequirements')}</th><th>{t('confirmedPortions')}</th><th>{t('tentativePortions')}</th></tr></thead><tbody>{totals.map((r,i)=><tr key={i}><td>{r.day}</td><td>{t(r.meal as 'breakfast'|'lunch'|'dinner')}</td><td>{r.standard?t('standardPortions'):r.food||'—'}</td><td>{r.diet||'—'}</td><td>{r.confirmed}</td><td>{r.tentative}</td></tr>)}</tbody></table>}
  {review.length>0&&<div className="notice"><strong>{t('needsReview')}</strong><ul>{review.map((r,i)=><li key={i}>{r.name} · {r.day} · {t(r.meal as 'breakfast'|'lunch'|'dinner')} · {r.portions} {t('portions').toLowerCase()}</li>)}</ul></div>}
 </section>;
}
