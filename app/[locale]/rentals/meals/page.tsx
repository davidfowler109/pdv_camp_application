import {MealPlanResults} from '../../meal-plan-results';
import {notFound,redirect} from 'next/navigation';
import {getDatabase} from '../../../../lib/database';
import {currentRole} from '../../../../lib/session';
import {isLocale} from '../../../../lib/copy';
import {dateParts,panamaDate} from '../../../../lib/registration';
import {mealPlanCopy} from '../../../../lib/meal-plan-copy';
import {kitchenActivities,kitchenRows,filterKitchenRows,type ActivityKind} from '../../../../lib/meal-plan';
import {mealTypes} from '../../../../lib/meal-schedule';
import {ReviewFrame} from '../../intake/review-frame';
import {MealPlanEditor} from '../../meal-plan-editor';
import {PrintButton} from '../../intake/print/print-button';
type Query={from?:string;until?:string;scope?:string;meal?:string|string[];kind?:string|string[];group?:string;needs?:string;needText?:string;plan?:string};
export default async function MealPlan({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<Query>}){
 const {locale}=await params;if(!isLocale(locale))notFound();const role=await currentRole();if(!['leadership','kitchen'].includes(role??''))redirect('/'+locale);
 const q=await searchParams,t=mealPlanCopy[locale],from=q.from&&dateParts(q.from)?q.from:panamaDate(),until=q.until&&dateParts(q.until)?q.until:new Date(Date.parse(from)+30*86400000).toISOString().slice(0,10);
 const valid=until>=from&&(Date.parse(until)-Date.parse(from))/86400000<=366;
 const activities=await kitchenActivities(await getDatabase()),kinds:ActivityKind[]=['camp','event','visit','rental'];
 const list=(v:string|string[]|undefined)=>v?Array.isArray(v)?v:[v]:[];
 const meals=list(q.meal).filter(m=>mealTypes.includes(m as typeof mealTypes[number])),types=list(q.kind).filter(k=>kinds.includes(k as ActivityKind));
 const filters={from,until,meals,kinds:types,scope:q.scope,group:q.group,needs:q.needs,needText:q.needText};
 const rows=valid?filterKitchenRows(kitchenRows(activities),filters):[];
 const order=(a:{day:string;meal:typeof mealTypes[number]},b:{day:string;meal:typeof mealTypes[number]})=>a.day.localeCompare(b.day)||mealTypes.indexOf(a.meal)-mealTypes.indexOf(b.meal);
 rows.sort((a,b)=>order(a,b)||a.name.localeCompare(b.name));
 const selected=activities.find(a=>a.kind+':'+a.id===q.plan),base='/'+locale+'/rentals/meals';
 const group=activities.find(a=>a.kind+':'+a.id===q.group);
 const filterSummary=[{label:t.from,value:from},{label:t.until,value:until},{label:t.meal,value:meals.length?meals.map(m=>t[m as typeof mealTypes[number]]).join(', '):t.allMeals},{label:t.kind,value:types.length?types.map(k=>t[k as ActivityKind]).join(', '):t.allTypes},{label:t.group,value:group?t[group.kind]+' · '+group.name:q.group||t.allGroups},{label:t.needs,value:q.needs?t[q.needs as 'food'|'diet'|'unknown'|'standard'|'special']??q.needs:t.allNeeds},{label:t.textSearch,value:q.needText?.trim()||t.noText},{label:t.scope,value:q.scope==='confirmed'?t.confirmed:q.scope==='estimated'?t.estimated:t.both}];
 return <ReviewFrame locale={locale} section="rentals/meals" title={t.title}><p>{t.help}</p><p>{t.source}</p>
 <form method="get" action={base} className="card no-print"><div className="grid"><label>{t.from}<input name="from" type="date" required defaultValue={from}/></label><label>{t.until}<input name="until" type="date" min={from} required defaultValue={until}/></label><label>{t.scope}<select name="scope" defaultValue={q.scope??'all'}><option value="all">{t.both}</option><option value="confirmed">{t.confirmed}</option><option value="estimated">{t.estimated}</option></select></label></div>
 <details open={Boolean(meals.length||types.length||q.group||q.needs||q.needText)}><summary>{t.more}</summary><div className="grid"><fieldset><legend>{t.meal}</legend>{mealTypes.map(m=><label className="check" key={m}><input type="checkbox" name="meal" value={m} defaultChecked={meals.includes(m)}/>{t[m]}</label>)}</fieldset><fieldset><legend>{t.kind}</legend>{kinds.map(k=><label className="check" key={k}><input type="checkbox" name="kind" value={k} defaultChecked={types.includes(k)}/>{t[k]}</label>)}</fieldset><label>{t.group}<select name="group" defaultValue={q.group??''}><option value="">{t.all}</option>{activities.map(a=><option key={a.kind+a.id} value={a.kind+':'+a.id}>{t[a.kind]} · {a.name}</option>)}</select></label><label>{t.needs}<select name="needs" defaultValue={q.needs??''}><option value="">{t.all}</option>{(['food','diet','special','unknown','standard'] as const).map(k=><option key={k} value={k}>{t[k]}</option>)}</select><input name="needText" aria-label={t.needs} defaultValue={q.needText} placeholder={locale==='en'?'e.g. gluten':'p. ej. gluten'} maxLength={120}/></label></div></details><button>{t.view}</button></form>
 {!valid&&<p className="notice" role="alert">{locale==='en'?'Choose an end date on or after the start, within 366 days.':'Elija una fecha final igual o posterior al inicio, dentro de 366 días.'}</p>}
 {role==='leadership'&&<details className="card no-print" open={Boolean(selected)}><summary>{t.review}</summary><p>{t.approval}</p><form method="get" action={base}><input name="from" type="hidden" value={from}/><input name="until" type="hidden" value={until}/><label>{t.group}<select name="plan" defaultValue={q.plan??''} required><option value="">—</option>{activities.filter(a=>a.kind!=='rental').map(a=><option key={a.kind+a.id} value={a.kind+':'+a.id}>{t[a.kind]} · {a.name}</option>)}</select></label><button>{t.review}</button></form>{selected&&selected.kind!=='rental'&&<MealPlanEditor key={selected.kind+selected.id+selected.signature+(selected.saved?.revision??0)} locale={locale} activity={{kind:selected.kind,id:selected.id,name:selected.name,start:selected.start,end:selected.end,people:selected.people,staff:selected.staff,pending:selected.pending,source:selected.source,signature:selected.signature,saved:selected.saved}}/>}</details>}
 <p className="no-print">{t.weekly}</p><div className="no-print"><PrintButton label={t.print}/></div>
 <article className="rental-document"><h2>{t.title} · {from} – {until}</h2><MealPlanResults locale={locale} rows={rows} filters={filterSummary}/></article></ReviewFrame>;
}
