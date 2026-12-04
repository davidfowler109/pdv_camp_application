import {createHash} from 'node:crypto';
import type {Database} from './database';
import {mealSchedule,mealTypes,type MealType} from './meal-schedule.ts';
import {getVisitPlan,calculateVisitBudget} from './visit-itinerary.ts';
import {dateParts} from './registration.ts';
import {mealNeedsProblems,type RentalMealNeeds} from './rental-meal-needs.ts';
export type ActivityKind='camp'|'event'|'visit'|'rental';
export type Preparation={food:string;diet:string;unknown:boolean;portions:number};
export type KitchenMeal={day:string;meal:MealType;portions:number;enabled:boolean;notes:string;needs?:RentalMealNeeds|null};
type Person={food:string;diet:string;foodAnswer:string;dietAnswer:string};
export type KitchenActivity={kind:ActivityKind;id:string;name:string;start:string;end:string;people:number;staff:number;pending:number;source:KitchenMeal[];peopleNeeds:Person[];signature:string;rentalState?:string;rentalNeeds?:Record<string,RentalMealNeeds|null>;saved?:KitchenSaved};
export type KitchenSaved={revision:number;source_signature:string;meals:KitchenMeal[];extra_staff:number;guests:number;recorded_by:string;notes:string;approved:boolean};
export type KitchenRow={kind:ActivityKind;id:string;name:string;day:string;meal:MealType;portions:number;confirmed:number;estimated:number;notes:string;prep:Preparation[];review:boolean};
const key=(day:string,meal:string)=>day+':'+meal;
const signature=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function prepare(people:Person[],total:number):Preparation[]{
 const groups=new Map<string,Preparation>();
 for(const p of people.slice(0,total)){
  const food=p.foodAnswer==='yes'?p.food:'',diet=p.dietAnswer==='yes'?p.diet:'';
  const unknown=!['yes','none'].includes(p.foodAnswer)||!['yes','none'].includes(p.dietAnswer)||(p.foodAnswer==='yes'&&!food)||(p.dietAnswer==='yes'&&!diet);
  const k=JSON.stringify([food.toLowerCase(),diet.toLowerCase(),unknown]),old=groups.get(k);if(old)old.portions++;else groups.set(k,{food,diet,unknown,portions:1});
 }
 if(total>people.length)groups.set('unrecorded',{food:'',diet:'',unknown:true,portions:total-people.length});
 return [...groups.values()];
}
export async function kitchenActivities(db:Database):Promise<KitchenActivity[]>{
 const result:KitchenActivity[]=[];
 const add=(activity:Omit<KitchenActivity,'signature'>)=>result.push({...activity,signature:signature(activity)});
 const weeks=(await db.query<{id:number;name:string;start:string;end:string}>(`SELECT id,name,starts_on::text AS start,ends_on::text AS end FROM camp_week WHERE starts_on IS NOT NULL AND ends_on IS NOT NULL ORDER BY id`)).rows;
 for(const w of weeks){
  const people=(await db.query<Person&{status:string}>(`SELECT COALESCE(details->>'foodDetails','') AS food,COALESCE(details->>'dietDetails','') AS diet,COALESCE(details->>'food','') AS "foodAnswer",COALESCE(details->>'diet','') AS "dietAnswer",place_status AS status FROM registration WHERE week_id=$1 AND place_status<>'released' ORDER BY id`,[w.id])).rows;
  const staff=(await db.query<{count:number}>(`SELECT count(DISTINCT staff_id)::integer AS count FROM (
   SELECT x.staff_id FROM weekly_dorm_staff x JOIN weekly_dorm d USING(week_id,dorm_id) JOIN staff_member s ON s.id=x.staff_id WHERE x.week_id=$1 AND d.in_service AND s.active
   UNION SELECT x.staff_id FROM weekly_staff_assignment x JOIN staff_member s ON s.id=x.staff_id WHERE x.week_id=$1 AND s.active) staff`,[w.id])).rows[0].count;
  add({kind:'camp',id:String(w.id),name:w.name,start:w.start,end:w.end,people:people.length,staff,pending:people.filter(p=>p.status==='pending').length,peopleNeeds:people,source:mealSchedule(w.start,w.end,true).map(slot=>({...slot,portions:people.length+staff,enabled:true,notes:''}))});
 }
 const events=(await db.query<{id:string;name:string;start:string;end:string}>(`SELECT id,name,to_char(starts_at,'YYYY-MM-DD"T"HH24:MI') AS start,to_char(ends_at,'YYYY-MM-DD"T"HH24:MI') AS end FROM special_event WHERE cancelled_at IS NULL ORDER BY id`)).rows;
 for(const e of events){const people=(await db.query<Person&{status:string}>(`SELECT COALESCE(food,'') AS food,COALESCE(diet,'') AS diet,COALESCE(food_answer,'') AS "foodAnswer",COALESCE(diet_answer,'') AS "dietAnswer",place_status AS status FROM event_attendee WHERE event_id=$1 AND place_status<>'released' ORDER BY id`,[e.id])).rows;
  add({kind:'event',...e,people:people.length,staff:0,pending:people.filter(p=>p.status==='pending').length,peopleNeeds:people,source:mealSchedule(e.start,e.end).map(slot=>({...slot,portions:people.length,enabled:true,notes:''}))});
 }
 const visits=(await db.query<{id:string}>('SELECT id FROM church_visit WHERE cancelled_at IS NULL ORDER BY id')).rows;
 for(const v of visits){const plan=(await getVisitPlan(db,v.id))!,budget=calculateVisitBudget(plan);
  const people=(await db.query<Person>(`SELECT COALESCE(details->>'food','') AS food,COALESCE(details->>'diet','') AS diet,COALESCE(details->>'foodAnswer','') AS "foodAnswer",COALESCE(details->>'dietAnswer','') AS "dietAnswer" FROM church_visitor WHERE visit_id=$1 AND withdrawn_at IS NULL ORDER BY id`,[v.id])).rows;
  // Role-specific or custom meal quantities cannot be matched safely to individual needs.
  const allTravelers=budget.lines.filter(l=>l.meal_source==='camp').every(l=>l.applies_to==='all'&&l.quantity===budget.count);
  add({kind:'visit',id:v.id,name:plan.visit.name,start:plan.visit.start,end:plan.visit.end,people:budget.count,staff:0,pending:0,peopleNeeds:allTravelers?people:[],source:budget.meals.filter(m=>m.camp>0&&m.day>=plan.visit.start&&m.day<=plan.visit.end).map(m=>({day:m.day,meal:m.meal,portions:m.camp,enabled:true,notes:''}))});
 }
 const rentals=(await db.query<{id:string;name:string;start:string;end:string;reserved_count:number;state:string}>(`SELECT id,name,to_char(starts_at,'YYYY-MM-DD"T"HH24:MI') AS start,to_char(ends_at,'YYYY-MM-DD"T"HH24:MI') AS end,reserved_count,state FROM camp_rental WHERE state<>'cancelled' ORDER BY id`)).rows;
 for(const r of rentals){const meals=(await db.query<KitchenMeal&{needs:RentalMealNeeds|null}>(`SELECT day::text,meal,portions,notes,needs,true AS enabled FROM rental_meal WHERE rental_id=$1 ORDER BY day,meal`,[r.id])).rows;
  add({kind:'rental',id:r.id,name:r.name,start:r.start,end:r.end,people:r.reserved_count,staff:0,pending:0,rentalState:r.state,peopleNeeds:[],source:meals,rentalNeeds:Object.fromEntries(meals.map(m=>[key(m.day,m.meal),m.needs]))});
 }
 const saved=(await db.query<KitchenSaved&{kind:ActivityKind;activity_id:string}>('SELECT * FROM kitchen_plan')).rows;
 for(const a of result)a.saved=saved.find(s=>s.kind===a.kind&&s.activity_id===a.id);
 return result;
}
export function kitchenRows(activities:KitchenActivity[]):KitchenRow[]{
 return activities.flatMap(a=>{
  const saved=a.saved,current=Boolean(saved&&saved.source_signature===a.signature);
  const source=current?saved!.meals:a.source;
  const extra=(saved?.extra_staff??0)+(saved?.guests??0);
  return source.filter(m=>m.enabled&&m.portions+(!current?extra:0)>0).map(m=>{
   const portions=m.portions+(!current?extra:0),n=m.needs??a.rentalNeeds?.[key(m.day,m.meal)];
   let prep:Preparation[];
   if(n){const special=n.groups.reduce((s,g)=>s+g.portions,0),known=['none','yes'].includes(n.food)&&['none','yes'].includes(n.diet);
    prep=[...n.groups.map(g=>({...g,unknown:!known})),...(m.portions>special?[{food:'',diet:'',unknown:!known,portions:m.portions-special}]:[])];
    if(extra>0&&!current)prep.push({food:'',diet:'',unknown:true,portions:extra});
    if(prep.reduce((s,g)=>s+g.portions,0)!==portions)prep=[{food:'',diet:'',unknown:true,portions}];
   }else prep=prepare(a.peopleNeeds,portions);
   // A manual quantity reduction makes the identity of those eating uncertain.
   if(!m.needs&&portions<a.peopleNeeds.length)prep=[{food:'',diet:'',unknown:true,portions}];
   const approved=current&&saved!.approved;
   const confirmed=approved||(a.kind==='rental'&&!saved&&['confirmed','completed'].includes(a.rentalState??''));
   return {kind:a.kind,id:a.id,name:a.name,day:m.day,meal:m.meal,portions,confirmed:confirmed?portions:0,estimated:confirmed?0:portions,notes:[m.notes,saved?.notes].filter(Boolean).join(' · '),prep,review:!approved&&a.kind!=='rental'||Boolean(saved&&!current)};
  });
 });
}
export type MealFilters={from:string;until:string;meal?:string;kind?:string;meals?:string[];kinds?:string[];needText?:string;group?:string;needs?:string;scope?:string};
export function filterKitchenRows(rows:KitchenRow[],f:MealFilters):KitchenRow[]{
 return rows.filter(r=>r.day>=f.from&&r.day<=f.until&&(!f.meal||r.meal===f.meal)&&(!f.meals?.length||f.meals.includes(r.meal))&&(!f.kind||r.kind===f.kind)&&(!f.kinds?.length||f.kinds.includes(r.kind))&&(!f.group||r.kind+':'+r.id===f.group)&&(f.scope!=='confirmed'||r.confirmed>0)&&(f.scope!=='estimated'||r.estimated>0)).flatMap(r=>{
  const prep=r.prep.filter(g=>!f.needs||f.needs==='food'&&Boolean(g.food)||f.needs==='diet'&&Boolean(g.diet)||f.needs==='special'&&Boolean(g.food||g.diet)||f.needs==='unknown'&&g.unknown||f.needs==='standard'&&!g.unknown&&!g.food&&!g.diet);
  const selectedPrep=f.needText?prep.filter(g=>(g.food+' '+g.diet).toLowerCase().includes(f.needText!.trim().toLowerCase())):prep;
  const portions=selectedPrep.reduce((s,g)=>s+g.portions,0);return portions?[{...r,prep:selectedPrep,portions,confirmed:r.confirmed?portions:0,estimated:r.estimated?portions:0}]:[];
 });
}
export async function saveKitchenPlan(db:Database,form:FormData){
 const read=(k:string)=>String(form.get(k)??''),kind=read('kind'),id=read('id'),actor=read('actor').trim(),notes=read('notes').trim();
 if(!['camp','event','visit'].includes(kind)||!actor||actor.length>160||notes.length>1000)return 'invalid';
 const extra=Number(read('extra')),guests=Number(read('guests')),revision=Number(read('revision'));
 if(![extra,guests,revision].every(n=>Number.isInteger(n)&&n>=0&&n<=10000))return 'invalid';
 // Serialize initial creation as well as subsequent reviews of the same activity.
 await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[kind+':'+id]);
 const activity=(await kitchenActivities(db)).find(a=>a.kind===kind&&a.id===id);if(!activity)return 'closed';
 if(activity.signature!==read('signature')||(activity.saved?.revision??0)!==revision)return 'stale';
 let meals:KitchenMeal[];try{meals=JSON.parse(read('meals'));}catch{return 'invalid';}
 if(!Array.isArray(meals)||meals.length>1101)return 'invalid';const seen=new Set<string>();
 for(const m of meals){const k=key(m.day,m.meal);if(!dateParts(m.day)||m.day<activity.start.slice(0,10)||m.day>activity.end.slice(0,10)||!mealTypes.includes(m.meal)||seen.has(k)||!Number.isInteger(m.portions)||m.portions<0||m.portions>30000||typeof m.enabled!=='boolean'||typeof m.notes!=='string'||m.notes.length>500||mealNeedsProblems(m.needs,m.portions,'needs').length>0)return 'invalid';seen.add(k);}
 const approved=form.get('approved')==='yes';
 await db.query(`INSERT INTO kitchen_plan(kind,activity_id,revision,source_signature,meals,extra_staff,guests,recorded_by,notes,approved)
 VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10) ON CONFLICT(kind,activity_id) DO UPDATE SET revision=excluded.revision,source_signature=excluded.source_signature,meals=excluded.meals,extra_staff=excluded.extra_staff,guests=excluded.guests,recorded_by=excluded.recorded_by,notes=excluded.notes,approved=excluded.approved,recorded_at=CURRENT_TIMESTAMP`,[kind,id,revision+1,activity.signature,JSON.stringify(meals),extra,guests,actor,notes,approved]);
 await db.query('INSERT INTO kitchen_plan_history(kind,activity_id,revision,snapshot,recorded_by) VALUES($1,$2,$3,$4::jsonb,$5)',[kind,id,revision+1,JSON.stringify({signature:activity.signature,meals,extra,guests,notes,approved}),actor]);return 'saved';
}
