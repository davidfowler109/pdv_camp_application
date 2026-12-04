'use client';
import {useActionState,useEffect,useRef,useState} from 'react';
import {mealPlanCopy} from '../../lib/meal-plan-copy';
import type {KitchenActivity,KitchenMeal} from '../../lib/meal-plan';
import {MealNeedsEditor} from './rentals/meal-needs-editor';
import {emptyMealNeeds} from '../../lib/rental-meal-needs';
import {mealTypes} from '../../lib/meal-schedule';
import {reviewMeals} from './meal-plan-actions';
type Activity=Pick<KitchenActivity,'kind'|'id'|'name'|'start'|'end'|'people'|'staff'|'pending'|'source'|'signature'|'saved'>;
export function MealPlanEditor({locale,activity:a}:{locale:'en'|'es';activity:Activity}){
 const t=mealPlanCopy[locale],current=a.saved?.source_signature===a.signature;
 const [extra,setExtra]=useState(a.saved?.extra_staff??0),[guests,setGuests]=useState(a.saved?.guests??0);
 const options=()=>{
  const slots:KitchenMeal[]=[];const source=current?a.saved!.meals:a.source;
  if(a.kind==='visit')return source.map(m=>({...m,portions:m.portions+(!current?(a.saved?.extra_staff??0)+(a.saved?.guests??0):0)}));
  for(let ms=Date.parse(a.start.slice(0,10)),last=Date.parse(a.end.slice(0,10)),n=0;ms<=last&&n<=366;ms+=86400000,n++){
   const day=new Date(ms).toISOString().slice(0,10);for(const meal of mealTypes){const existing=source.find(m=>m.day===day&&m.meal===meal);slots.push(existing??{day,meal,enabled:false,portions:a.people+a.staff+(a.saved?.extra_staff??0)+(a.saved?.guests??0),notes:''});}
  }
  return slots.map(m=>({...m,portions:m.portions+(!current&&source.some(s=>s.day===m.day&&s.meal===m.meal)?(a.saved?.extra_staff??0)+(a.saved?.guests??0):0)}));
 };
 const [rows,setRows]=useState(options),[result,action,busy]=useActionState(reviewMeals,null),message=useRef<HTMLParagraphElement>(null);
 useEffect(()=>{if(result)message.current?.focus();},[result]);
 const update=(i:number,patch:Partial<KitchenMeal>)=>setRows(rows=>rows.map((r,j)=>i===j?{...r,...patch}:r));
 const changeExtra=(value:number,guest:boolean)=>{const old=guest?guests:extra,delta=value-old;if(guest)setGuests(value);else setExtra(value);setRows(rows=>rows.map(r=>({...r,portions:Math.max(0,r.portions+delta)})));};
 return <form action={action} className="card no-print"><h3>{a.name} · {t.review}</h3><p>{t.headcounts}: {a.people} · {t.staff}: {a.staff} · {t.pending}: {a.pending}</p><p>{t.missing}</p>{a.saved&&!current&&<p className="notice">{t.changed}</p>}
  <input type="hidden" name="kind" value={a.kind}/><input type="hidden" name="id" value={a.id}/><input type="hidden" name="revision" value={a.saved?.revision??0}/><input type="hidden" name="signature" value={a.signature}/><input type="hidden" name="meals" value={JSON.stringify(rows)}/>
  <div className="grid"><label>{t.extra}<input name="extra" type="number" min={0} max={10000} required value={extra} onChange={e=>changeExtra(Number(e.target.value),false)}/></label><label>{t.guests}<input name="guests" type="number" min={0} max={10000} required value={guests} onChange={e=>changeExtra(Number(e.target.value),true)}/></label></div>
  <div className="roster-scroll"><table className="roster-table"><thead><tr><th>{t.day}</th><th>{t.meal}</th><th>{t.include}</th><th>{t.portions}</th><th>{t.notes}</th><th>{t.needs}</th></tr></thead><tbody>{rows.map((r,i)=><tr key={r.day+r.meal}><td>{r.day}</td><td>{t[r.meal]}</td><td><input aria-label={t.include+' '+r.day+' '+t[r.meal]} type="checkbox" checked={r.enabled} onChange={e=>update(i,{enabled:e.target.checked})}/></td><td><input aria-label={t.portions+' '+r.day+' '+t[r.meal]} type="number" min={0} max={30000} required value={r.portions} onChange={e=>update(i,{portions:Number(e.target.value)})}/></td><td><input aria-label={t.notes+' '+r.day+' '+t[r.meal]} maxLength={500} value={r.notes} onChange={e=>update(i,{notes:e.target.value})}/></td><td><details><summary>{t.needs}</summary><label className="check"><input type="checkbox" checked={Boolean(r.needs)} onChange={e=>update(i,{needs:e.target.checked?emptyMealNeeds():null})}/>{locale==='en'?'Enter reviewed requirement counts instead of registration totals':'Ingresar cantidades revisadas en vez de los totales de inscripciones'}</label>{r.needs&&<MealNeedsEditor locale={locale} index={i} portions={r.portions} needs={r.needs} onChange={needs=>update(i,{needs})}/>}</details></td></tr>)}</tbody></table></div>
  <div className="grid"><label>{t.actor}<input name="actor" required maxLength={160}/></label><label>{t.notes}<textarea name="notes" maxLength={1000} defaultValue={a.saved?.notes}/></label></div>
  <label className="check"><input name="approved" type="checkbox" value="yes"/>{t.approve}</label><p>{t.approval}</p>
  {result&&<p ref={message} tabIndex={-1} role={result==='saved'?'status':'alert'}>{t[result as 'saved'|'invalid'|'stale'|'closed'|'unavailable']}</p>}<button disabled={busy}>{t.save}</button>
 </form>;
}
