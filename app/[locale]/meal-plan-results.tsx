import type {KitchenRow} from '../../lib/meal-plan';
import {mealPlanCopy} from '../../lib/meal-plan-copy';
import {mealTypes} from '../../lib/meal-schedule';
export function MealPlanResults({locale,rows,filters}:{locale:'en'|'es';rows:KitchenRow[];filters:{label:string;value:string}[]}){
 const t=mealPlanCopy[locale],confirmed=rows.reduce((s,r)=>s+r.confirmed,0),estimated=rows.reduce((s,r)=>s+r.estimated,0);
 const details=rows.flatMap(r=>r.prep.map(g=>({...r,food:g.food,diet:g.diet,unknown:g.unknown,confirmed:r.confirmed?g.portions:0,estimated:r.estimated?g.portions:0,portions:g.portions})));
 const daily=new Map<string,{day:string;meal:KitchenRow['meal'];confirmed:number;estimated:number}>();
 const prep=new Map<string,{day:string;meal:KitchenRow['meal'];food:string;diet:string;unknown:boolean;confirmed:number;estimated:number}>();
 for(const r of rows){const k=r.day+r.meal,entry=daily.get(k)??{day:r.day,meal:r.meal,confirmed:0,estimated:0};entry.confirmed+=r.confirmed;entry.estimated+=r.estimated;daily.set(k,entry);}
 for(const r of details){const k=JSON.stringify([r.day,r.meal,r.food.toLowerCase(),r.diet.toLowerCase(),r.unknown]),entry=prep.get(k)??{day:r.day,meal:r.meal,food:r.food,diet:r.diet,unknown:r.unknown,confirmed:0,estimated:0};entry.confirmed+=r.confirmed;entry.estimated+=r.estimated;prep.set(k,entry);}
 const order=(a:{day:string;meal:KitchenRow['meal']},b:{day:string;meal:KitchenRow['meal']})=>a.day.localeCompare(b.day)||mealTypes.indexOf(a.meal)-mealTypes.indexOf(b.meal);
 return <>
  <section aria-label={t.appliedFilters}><h3>{t.appliedFilters}</h3><dl className="meal-filter-summary">{filters.map(f=><div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl></section>
  <p>{t.filterHelp}</p><h3>{t.total}</h3><p><strong>{t.confirmed}: {confirmed}</strong> · <strong>{t.estimated}: {estimated}</strong> · {t.totalPortions}: {confirmed+estimated}</p>
  {!rows.length?<p>{t.empty}</p>:<>
   <h3>{t.results}</h3><div className="roster-scroll"><table className="roster-table" data-meal-results><caption className="visually-hidden">{t.results}</caption><thead><tr>{[t.day,t.meal,t.kind,t.name,t.food,t.diet,t.confirmed,t.estimated,t.totalPortions].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{details.map((r,i)=><tr key={i}><td>{r.day}</td><td>{t[r.meal]}</td><td>{t[r.kind]}</td><th scope="row">{r.name}{r.review&&<p>{t.estimate}</p>}{r.unknown&&<p>{t.unknown}</p>}{r.notes&&<><details className="no-print"><summary>{t.notes}</summary><p className="rental-prewrap">{r.notes}</p></details><p className="meal-results-notes-print rental-prewrap">{r.notes}</p></>}</th><td>{r.food||(!r.unknown&&!r.diet?t.standard:'—')}</td><td>{r.diet||'—'}</td><td>{r.confirmed}</td><td>{r.estimated}</td><td>{r.portions}</td></tr>)}</tbody><tfoot><tr><th scope="row" colSpan={6}>{t.total}</th><td>{confirmed}</td><td>{estimated}</td><td>{confirmed+estimated}</td></tr></tfoot></table></div>
   <h3>{t.dailySummary}</h3><div className="roster-scroll"><table className="roster-table" data-meal-daily-summary><thead><tr>{[t.day,t.meal,t.confirmed,t.estimated,t.totalPortions].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{[...daily.values()].sort(order).map(r=><tr key={r.day+r.meal}><td>{r.day}</td><td>{t[r.meal]}</td><td>{r.confirmed}</td><td>{r.estimated}</td><td>{r.confirmed+r.estimated}</td></tr>)}</tbody><tfoot><tr><th colSpan={2} scope="row">{t.total}</th><td>{confirmed}</td><td>{estimated}</td><td>{confirmed+estimated}</td></tr></tfoot></table></div>
   <h3>{t.prep}</h3><div className="roster-scroll"><table className="roster-table"><thead><tr>{[t.day,t.meal,t.food,t.diet,t.preparationStatus,t.confirmed,t.estimated].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{[...prep.values()].sort(order).map((r,i)=><tr key={i}><td>{r.day}</td><td>{t[r.meal]}</td><td>{r.food||'—'}</td><td>{r.diet||'—'}</td><td>{r.unknown?t.unknown:!r.food&&!r.diet?t.standard:'—'}</td><td>{r.confirmed}</td><td>{r.estimated}</td></tr>)}</tbody></table></div>
  </>}
 </>;
}
