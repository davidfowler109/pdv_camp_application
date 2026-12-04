import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {mealSchedule} from '../lib/meal-schedule.ts';
import {kitchenActivities,kitchenRows,filterKitchenRows,saveKitchenPlan,type KitchenRow} from '../lib/meal-plan.ts';
test('meal windows cover nights, departure cutoffs, and explicit day visits',()=>{
 const meals=mealSchedule('2027-01-10','2027-01-14',true);assert.equal(meals.length,12);
 assert.deepEqual(meals.filter(m=>m.day==='2027-01-10').map(m=>m.meal),['lunch','dinner']);
 assert.deepEqual(meals.filter(m=>m.day==='2027-01-14').map(m=>m.meal),['breakfast']);
 assert.deepEqual(mealSchedule('2027-01-10T10:00','2027-01-11T11:00').map(m=>m.meal),['lunch','dinner','breakfast']);
 assert.deepEqual(mealSchedule('2027-01-10T14:00','2027-01-11T14:00').map(m=>m.meal),['dinner','breakfast','lunch']);
 assert.deepEqual(mealSchedule('2027-01-10T20:00','2027-01-11T09:00'),[]);
 assert.deepEqual(mealSchedule('2027-01-10T08:00','2027-01-10T20:00'),[]);
 assert.deepEqual(mealSchedule('invalid','invalid'),[]);
});
test('filters count only visible preparation portions and never double count combined needs',()=>{
 const row:KitchenRow={kind:'camp',id:'1',name:'Fictional camp',day:'2027-01-10',meal:'lunch',portions:12,confirmed:12,estimated:0,notes:'',review:false,prep:[{food:'Peanut',diet:'Gluten-free',unknown:false,portions:2},{food:'',diet:'Gluten-free',unknown:false,portions:3},{food:'',diet:'',unknown:false,portions:6},{food:'',diet:'',unknown:true,portions:1}]};
 const filter={from:'2027-01-10',until:'2027-01-10'};
 assert.equal(filterKitchenRows([row],{...filter,needs:'special'})[0].portions,5);
 assert.equal(filterKitchenRows([row],{...filter,needs:'diet'})[0].confirmed,5);
 assert.equal(filterKitchenRows([row],{...filter,needs:'food'})[0].confirmed,2);
 assert.equal(filterKitchenRows([row],{...filter,needs:'unknown'})[0].confirmed,1);
 assert.equal(filterKitchenRows([row],{...filter,needText:'PEANUT'})[0].portions,2);
 assert.equal(filterKitchenRows([row],{...filter,needs:'standard'})[0].portions,6);
 assert.equal(filterKitchenRows([row],{...filter,meals:['dinner']}).length,0);
 assert.equal(filterKitchenRows([row],{...filter,kinds:['event']}).length,0);
 assert.equal(filterKitchenRows([row],{...filter,group:'camp:2'}).length,0);
 assert.equal(filterKitchenRows([row],{...filter,scope:'estimated'}).length,0);
});
test('combined kitchen sources, staff deduplication, review, stale edits and immutable history',async()=>{
 const db=new PGlite();try{
  for(const file of(await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
  const week=(await db.query<{id:number}>("INSERT INTO camp_week(name,minimum_age,maximum_age,capacity,starts_on,ends_on) VALUES('Fictional meal week',7,12,100,'2027-01-10','2027-01-14') RETURNING id")).rows[0].id;
  const building=(await db.query<{id:number}>("INSERT INTO building(name) VALUES('Fictional meal building') RETURNING id")).rows[0].id;
  const dorm=(await db.query<{id:number}>("INSERT INTO dorm(building_id,name,physical_beds) VALUES($1,'Cabin',20) RETURNING id",[building])).rows[0].id;
  await db.query("INSERT INTO weekly_dorm(week_id,dorm_id,minimum_age,maximum_age,usable_beds,guest_beds,gender_group,in_service) VALUES($1,$2,7,12,20,5,'female',true)",[week,dorm]);
  const staff=(await db.query<{id:number}>("INSERT INTO staff_member(name,adult,skills) VALUES('Fictional helper',true,ARRAY['guide','kitchen']) RETURNING id")).rows[0].id;
  await db.query("INSERT INTO weekly_dorm_staff(week_id,dorm_id,staff_id,assignment_role) VALUES($1,$2,$3,'guide')",[week,dorm,staff]);
  await db.query("INSERT INTO weekly_staff_assignment(week_id,staff_id,assignment_role) VALUES($1,$2,'kitchen')",[week,staff]);
  await db.query(`INSERT INTO registration(id,week_id,first_name,last_name,date_of_birth,gender_group,intake_channel,participation,notice_version,authorized_on,signer_role,signer_name,details,place_status)
   VALUES($1,$2,'Fictional','Camper','2018-01-01','female','online','granted','fixture','2026-01-01','guardian','Fictional guardian',$3::jsonb,'confirmed')`,[randomUUID(),week,JSON.stringify({food:'yes',foodDetails:'Peanut',diet:'yes',dietDetails:'Gluten-free'})]);
  const event=randomUUID();await db.query("INSERT INTO special_event(id,name,starts_at,ends_at,turnover_minutes,capacity,day_attendance,overnight_attendance) VALUES($1,'Fictional meal event','2027-01-10 10:00','2027-01-11 11:00',0,100,true,true)",[event]);
  const visit=randomUUID();await db.query("INSERT INTO church_visit(id,name,church_name,purpose,leader_name,leader_email,leader_phone,starts_at,ends_at,expected_students,expected_adults,expected_leaders) VALUES($1,'Fictional meal visit','Fictional church','Fixture','Fictional leader','test@example.test','DEMO','2027-01-10 08:00','2027-01-11 18:00',5,2,1)",[visit]);
  const activity=randomUUID();await db.query("INSERT INTO visit_activity(id,visit_id,day,title) VALUES($1,$2,'2027-01-10','Fixture lunch')",[activity,visit]);
  for(const source of ['camp','outside','packed'])await db.query("INSERT INTO visit_cost(id,visit_id,activity_id,description,payer,basis,applies_to,meal,meal_source) VALUES($1,$2,$3,'Fixture meal','church','person','all','lunch',$4)",[randomUUID(),visit,activity,source]);
  let activities=await kitchenActivities(db),camp=activities.find(a=>a.kind==='camp')!;
  assert.equal(camp.people,1);assert.equal(camp.staff,1);assert.equal(camp.source[0].portions,2); // Five guest beds are not five diners.
  assert.equal(activities.find(a=>a.id===event)!.source.length,3);
  assert.equal(activities.find(a=>a.id===visit)!.source[0].portions,8); // Outside and packed meals excluded.
  let rows=kitchenRows(activities);assert.equal(rows.find(r=>r.kind==='camp')!.estimated,2);
  assert.equal(rows.find(r=>r.kind==='camp')!.prep.reduce((s,g)=>s+g.portions,0),2);
  const form=new FormData();for(const[k,v]of Object.entries({kind:'camp',id:String(week),actor:'Fictional reviewer',revision:'0',signature:camp.signature,extra:'2',guests:'3',notes:'Fictional kitchen note',approved:'yes',meals:JSON.stringify(camp.source.map(m=>({...m,portions:7})))}))form.set(k,v);
  assert.equal(await db.transaction(tx=>saveKitchenPlan(tx,form)),'saved');
  assert.equal(await db.transaction(tx=>saveKitchenPlan(tx,form)),'stale');
  activities=await kitchenActivities(db);rows=kitchenRows(activities);assert.equal(rows.find(r=>r.kind==='camp')!.confirmed,7);
  assert.equal(rows.find(r=>r.kind==='camp')!.prep.find(p=>p.unknown)!.portions,6);
  await db.query("UPDATE registration SET details='{}'::jsonb WHERE week_id=$1",[week]);
  activities=await kitchenActivities(db);rows=kitchenRows(activities);assert.equal(rows.find(r=>r.kind==='camp')!.confirmed,0);assert.equal(rows.find(r=>r.kind==='camp')!.estimated,7);
  assert.equal((await db.query('SELECT * FROM kitchen_plan_history')).rows.length,1);
  await db.query('UPDATE special_event SET cancelled_at=CURRENT_TIMESTAMP WHERE id=$1',[event]);
  await db.query('UPDATE church_visit SET cancelled_at=CURRENT_TIMESTAMP WHERE id=$1',[visit]);
  activities=await kitchenActivities(db);assert.ok(!activities.some(a=>a.id===event||a.id===visit));
 }finally{await db.close();}
});
