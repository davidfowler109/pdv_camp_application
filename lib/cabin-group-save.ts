import type {Database} from "./database";
import {loadCabinPlanning} from "./cabin-planning.ts";
import {ageOn} from "./registration.ts";
import {lockFacilityRooms,roomConflict,endOfCampBlock} from "./facilities.ts";

export type CabinGroupInput={week:number;min:number;max:number|null;group:"female"|"male";rooms:number[];revision:number;confirmChanges:boolean};
export type CabinGroupStatus="saved"|"invalid"|"denied"|"stale"|"conflict"|"occupied"|"facilityConflict"|"confirmChanges"|"datesNeeded"|"unavailable";
export type CabinGroupResult={status:CabinGroupStatus;revision?:number};

// Caller supplies a transaction. Lock the week before rooms, matching check-in and weekly setup.
export async function saveCabinGroup(tx:Database,input:CabinGroupInput):Promise<CabinGroupResult> {
  if(!Number.isSafeInteger(input.week)||input.week<1||!Number.isSafeInteger(input.revision)||input.revision<0||
    !["female","male"].includes(input.group)||input.rooms.length>250||
    input.rooms.some(id=>!Number.isSafeInteger(id)||id<1)||new Set(input.rooms).size!==input.rooms.length)return {status:"invalid"};
  if(!(await tx.query("SELECT id FROM camp_week WHERE id=$1 FOR UPDATE",[input.week])).rows.length)return {status:"invalid"};
  const first=await loadCabinPlanning(tx,input.week,"2000-01-01");
  if(!first)return {status:"invalid"};
  if(first.week.cabin_plan_revision!==input.revision)return {status:"stale"};
  const band=first.bands.find(b=>b.group===input.group&&b.min===input.min&&b.max===input.max);
  if(!band)return {status:"invalid"};
  const removed=band.selected.filter(room=>!input.rooms.includes(room.id));
  const ids=[...new Set([...input.rooms,...removed.map(room=>room.id)])].sort((a,b)=>a-b);
  await lockFacilityRooms(tx,ids);
  // Re-read after inventory locks: an inventory edit may have completed while waiting.
  const plan=await loadCabinPlanning(tx,input.week,"2000-01-01");
  if(!plan)return {status:"invalid"};
  const rooms=input.rooms.map(id=>plan.rooms.find(room=>room.id===id));
  if(rooms.some(room=>!room||!room.inventory_active||(room.configured&&!room.open)||room.beds<=0))return {status:"invalid"};
  if(rooms.some(room=>room!.plan_group&&(room!.plan_group!==input.group||room!.plan_min!==input.min||room!.plan_max!==input.max)))return {status:"conflict"};
  if(removed.some(room=>room.occupants>0))return {status:"occupied"};
  if(input.rooms.length&&(!plan.week.start||!plan.week.end))return {status:"datesNeeded"};
  const occupied=(await tx.query<{birth:string;group:string;dorm_id:number}>(`SELECT r.date_of_birth::text AS birth,r.gender_group AS "group",p.dorm_id
    FROM camper_placement p JOIN registration r ON r.id=p.registration_id WHERE p.week_id=$1 AND p.dorm_id=ANY($2::integer[])`,[input.week,input.rooms])).rows;
  if(occupied.some(camper=>{
    const age=ageOn(camper.birth,plan.week.start!);
    return camper.group!==input.group||age===null||age<input.min||(input.max!==null&&age>input.max);
  })||rooms.some(room=>room!.occupants>room!.beds||(room!.occupants>0&&room!.leaders<2)))return {status:"occupied"};
  if(plan.week.start&&plan.week.end&&input.rooms.length) {
    if(await roomConflict(tx,input.rooms,plan.week.start,endOfCampBlock(plan.week.end),0,null,false))return {status:"facilityConflict"};
    if((await tx.query(`SELECT 1 FROM weekly_dorm wd JOIN camp_week w ON w.id=wd.week_id
      WHERE wd.week_id<>$1 AND wd.dorm_id=ANY($2::integer[]) AND wd.in_service
      AND w.starts_on < $4::date+1 AND w.ends_on+1 > $3::date LIMIT 1`,[input.week,input.rooms,plan.week.start,plan.week.end])).rows.length)return {status:"facilityConflict"};
  }
  if(input.confirmChanges!==true&&rooms.some(room=>room!.configured&&(room!.group!==input.group||room!.min!==input.min||room!.max!==input.max)))return {status:"confirmChanges"};
  // All checks precede writes, so failed requests cannot release a previous selection.
  for(const room of rooms)await tx.query(`INSERT INTO weekly_dorm(week_id,dorm_id,minimum_age,maximum_age,usable_beds,guest_beds,gender_group,in_service)
    VALUES($1,$2,$3,$4,NULL,0,$5,true) ON CONFLICT(week_id,dorm_id) DO UPDATE
    SET minimum_age=excluded.minimum_age,maximum_age=excluded.maximum_age,gender_group=excluded.gender_group`,[input.week,room!.id,input.min,input.max,input.group]);
  await tx.query("DELETE FROM weekly_cabin_plan WHERE week_id=$1 AND gender_group=$2 AND minimum_age=$3 AND maximum_age IS NOT DISTINCT FROM $4::integer",[input.week,input.group,input.min,input.max]);
  for(const id of input.rooms)await tx.query("INSERT INTO weekly_cabin_plan(week_id,dorm_id,minimum_age,maximum_age,gender_group) VALUES($1,$2,$3,$4,$5)",[input.week,id,input.min,input.max,input.group]);
  const revision=(await tx.query<{revision:number}>("UPDATE camp_week SET cabin_plan_revision=cabin_plan_revision+1 WHERE id=$1 RETURNING cabin_plan_revision AS revision",[input.week])).rows[0].revision;
  return {status:"saved",revision};
}
