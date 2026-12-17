"use server";

import { staffAvailability,staffRoleEligible,availabilityOverrideValid,recordAvailabilityOverrides } from "../../lib/staff-availability";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDatabase } from "../../lib/database";
import { isLocale, type Locale } from "../../lib/copy";
import { endOfCampBlock, lockFacilityRooms, roomConflict } from "../../lib/facilities";
import { dateParts } from "../../lib/registration";
import type {DormSaveResult,DormSaveStatus} from "../../lib/dorm-save";
import { camperBedCapacity, hasCabinTeam, integer } from "../../lib/housing";
import { allocatedCount, confirmedCount, lockWeek, moneyCents } from "../../lib/review";
import { currentRole, isRole, setSession, validDemoPassword } from "../../lib/session";

function string(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

function localeOf(form: FormData): Locale {
  const locale = string(form, "locale");
  return isLocale(locale) ? locale : "es";
}

function finish(form: FormData, status: "saved" | "invalid" | "denied" | "unavailable" | "groupConflict" | "facilityConflict" | "availabilityRequired" | "cabinPlanConflict"): never {
  const week = integer(form.get("week"), 1, 2147483647);
  redirect("/" + localeOf(form) + "?status=" + status + (week ? "&week=" + week : ""));
}

export async function changeLanguage(form: FormData) {
  const locale = localeOf(form);
  (await cookies()).set("pdv-language", locale, { path: "/", sameSite: "lax", maxAge: 31536000 });
  const section = string(form, "section");
  const rental = string(form,"rental"), rentalVersion = string(form,"rentalVersion"), rentalPayment = string(form,"rentalPayment");
  const week = integer(form.get("week"), 1, 2147483647);
  const followups = string(form,"followups");
  const query = new URLSearchParams();
  if(section.startsWith('rentals')&&/^[0-9a-f-]{36}$/i.test(rental))query.set('rental',rental);
  if(['rentals/agreement','rentals/quote'].includes(section)&&/^\d{1,9}$/.test(rentalVersion))query.set('version',rentalVersion);
  if(section==='rentals/receipt'&&/^\d{1,18}$/.test(rentalPayment))query.set('payment',rentalPayment);
  if (week) query.set("week",String(week));
  const receipt = string(form,"receipt");
  if (section === "register" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(receipt)) query.set("receipt",receipt);
  if (section === "intake" && ["open","overdue","today","undated"].includes(followups)) query.set("followups",followups);
  if (section === "intake/scholarships" && string(form,"scope") === "season") query.set("scope","season");
  if (section === "intake/new" && string(form,"method") === "paper") query.set("method","paper");
  const month = string(form,"month"), event = string(form,"event");
  if (section === "facilities" && /^20\d\d-(0[1-9]|1[0-2])$/.test(month)) query.set("month",month);
  if ((section === "events" || section === "events/attendees" || section === "events/housing") && (event === "new" || /^[a-f0-9-]{36}$/i.test(event))) query.set("event",event);
  const visit = string(form,"visit");
  if (["church-visits","church-visits/visitors","church-visits/housing","church-visits/attendance","church-visits/itinerary"].includes(section) && (visit === "new" || /^[a-f0-9-]{36}$/i.test(visit))) query.set("visit",visit);
  if (section === "church-visits/itinerary" && dateParts(string(form,"day"))) query.set("day",string(form,"day"));
  const visitor = string(form,"visitor");
  if (section === "church-visits/visitors" && /^[a-f0-9-]{36}$/i.test(visitor)) query.set("visitor",visitor);
  if (section.startsWith("overview") && /^(?:20\d\d|undated)$/.test(string(form,"season"))) query.set("season",string(form,"season"));
  const from = string(form,"from");
  if (from) query.set("from",from.slice(0,500));
  redirect("/" + locale + (/^(?:overview(?:\/review)?|rentals(?:\/(?:agreement|quote|receipt|meals))?|register|transport|housing|staff|facilities|church-visits(?:\/(?:attendance|housing|itinerary|visitors|(?:register|estimate)\/[0-9a-f-]{36}))?|events(?:\/(?:attendees|housing|register\/[0-9a-f-]{36}))?|health|check-in(?:\/dorms)?|departure(?:\/print)?|intake(?:\/(?:cabin-planning|scholarships|new|print|[0-9a-f-]{36}))?)$/.test(section) ? "/" + section : "") + (query.size ? "?" + query : ""));
}

export async function login(form: FormData) {
  const role = string(form, "role");
  const password = String(form.get("password") ?? "");
  const roleValid = isRole(role);
  const accepted = roleValid && validDemoPassword(role, password);
  if (!accepted) {
    // Boolean diagnostics only: never log credentials, form values, or session secrets.
    const configuredPassword = roleValid ? process.env["PDV_" + role.toUpperCase() + "_PASSWORD"] : undefined;
    console.warn("pilot_login_rejected", {
      roleValid,
      leadershipSelected: role === "leadership",
      passwordSubmitted: password.length > 0,
      demoEnabled: process.env.PDV_LOCAL_DEMO === "1",
      sessionSecretReady: (process.env.PDV_SESSION_SECRET?.length ?? 0) >= 32,
      rolePasswordReady: (configuredPassword?.length ?? 0) >= 12,
    });
    finish(form, "denied");
  }
  await setSession(role);
  redirect("/" + localeOf(form));
}

export async function logout(form: FormData) {
  (await cookies()).delete("pdv-session");
  if (process.env.PDV_TRUST_APP_SERVICE_AUTH === "1") redirect("/.auth/logout?post_logout_redirect_uri=" + encodeURIComponent("/"+localeOf(form)));
  redirect("/" + localeOf(form));
}

export async function saveWeek(form: FormData) {
  if (await currentRole() !== "leadership") finish(form, "denied");
  const id = integer(form.get("week"), 1, 2147483647);
  const name = string(form, "name");
  const min = integer(form.get("min"), 7, 18);
  const max = integer(form.get("max"), min ?? 7, 18);
  const openEnded = min === 18 && string(form,"max") === "";
  const capacity = integer(form.get("capacity"), 1, 250);
  const cabinGroupSize = form.has("cabinGroupSize") ? integer(form.get("cabinGroupSize"),1,3) : null;
  if(form.has("cabinGroupSize") && cabinGroupSize===null) finish(form,"invalid");
  const fee = moneyCents(string(form, "fee"));
  const earlyRaw = string(form,"earlyPrice"), earlyDeadline = string(form,"earlyDeadline");
  const earlyPrice = earlyRaw ? moneyCents(earlyRaw) : null;
  if ((earlyRaw || earlyDeadline) && (earlyPrice === null || fee === null || earlyPrice >= fee || !dateParts(earlyDeadline))) finish(form,"invalid");
  const awardLimit = integer(form.get("awardLimit"), 0, 250);
  const start = string(form,"start");
  const end = string(form,"end");
  if ((form.has("week") && !id) || ((!id || start || end) && (!dateParts(start) || !dateParts(end) || end < start)) || !name || name.length > 80 || min === null || (max === null && !openEnded) || capacity === null || fee === null || awardLimit === null) finish(form, "invalid");

  const db = await getDatabase();
  if (!id) {
    const { rows } = await db.query<{ id:number }>(
      "INSERT INTO camp_week(name,minimum_age,maximum_age,capacity,fee_cents,award_limit,starts_on,ends_on,early_bird_cents,early_bird_ends_on,cabin_age_group_size) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id",
      [name,min,max,capacity,fee,awardLimit,start,end,earlyPrice,earlyDeadline || null,cabinGroupSize ?? 2],
    );
    form.set("week",String(rows[0].id));
    finish(form,"saved");
  }
  const updated = await db.transaction(async tx => {
    if (!(await lockWeek(tx,id)) || await confirmedCount(tx,id) > capacity) return false;
    const prior=(await tx.query<{minimum_age:number;maximum_age:number|null;cabin_age_group_size:number}>("SELECT minimum_age,maximum_age,cabin_age_group_size FROM camp_week WHERE id=$1",[id])).rows[0];
    if((prior.minimum_age!==min||prior.maximum_age!==max||(cabinGroupSize!==null&&prior.cabin_age_group_size!==cabinGroupSize))&&(await tx.query("SELECT 1 FROM weekly_cabin_plan WHERE week_id=$1 LIMIT 1",[id])).rows.length)return "cabinPlanConflict" as const;
    if (await allocatedCount(tx,id) > awardLimit) return false;
    if (start && end) {
      const { rows } = await tx.query<{dorm_id:number}>(
        "SELECT dorm_id FROM weekly_dorm WHERE week_id=$1 AND in_service ORDER BY dorm_id",[id],
      );
      const rooms = (await lockFacilityRooms(tx,rows.map(row => row.dorm_id))).filter(room => room.active).map(room => room.id);
      if (await roomConflict(tx,rooms,start,endOfCampBlock(end),0,null,false)) return "facilityConflict" as const;
    }
    await tx.query("UPDATE camp_week SET name=$2, minimum_age=$3, maximum_age=$4, capacity=$5, fee_cents=$6, award_limit=$7, starts_on=$8, ends_on=$9, early_bird_cents=$10, early_bird_ends_on=$11, cabin_age_group_size=COALESCE($12,cabin_age_group_size) WHERE id=$1", [id,name,min,max,capacity,fee,awardLimit,start || null,end || null,earlyPrice,earlyDeadline || null,cabinGroupSize]);
    return true;
  });
  finish(form, updated === "facilityConflict" || updated === "cabinPlanConflict" ? updated : updated ? "saved" : "invalid");
}

export async function saveDormResult(form: FormData):Promise<DormSaveResult> {
  if (await currentRole() !== "leadership") return {status:"denied",problems:[]};
  const week = integer(form.get("week"), 1, 2147483647);
  const dorm = integer(form.get("dorm"), 1, 2147483647);
  const override = string(form, "usable");
  const usable = override ? integer(override, 0, 1000) : null;
  const guests = integer(form.get("guests"), 0, 1000);
  const min = integer(form.get("min"), 7, 18);
  const max = integer(form.get("max"), min ?? 7, 18);
  const openEnded = min === 18 && string(form,"max") === "";
  const group = string(form, "group");
  const assignments = form.getAll("staff").map(value => {
    const [role,id,...rest] = typeof value === "string" ? value.split(":") : [];
    const staffId = integer(id ?? null,1,2147483647);
    return !rest.length && staffId && role === "guide" ? {id:staffId,role} : null;
  });
  const staff = assignments.flatMap(assignment => assignment ? [assignment] : []);
  const problems:string[]=[];
  if(!week||!dorm)return {status:'invalid',problems:[]};
  if(override&&usable===null)problems.push('usable');if(guests===null)problems.push('guests');if(min===null)problems.push('min');if(max===null&&!openEnded)problems.push('max');
  if(group!=='female'&&group!=='male')problems.push('group');
  if(staff.length!==assignments.length||new Set(staff.map(item=>item.id)).size!==staff.length)problems.push('staff');
  if(problems.length)return {status:'invalid',problems};
  try {

  const db = await getDatabase();
  const saved = await db.transaction(async tx => {
    const campWeek = await lockWeek(tx,week);
    if (!campWeek) return false;
    const designated=(await tx.query<{minimum_age:number;maximum_age:number|null;gender_group:string}>("SELECT minimum_age,maximum_age,gender_group FROM weekly_cabin_plan WHERE week_id=$1 AND dorm_id=$2",[week,dorm])).rows[0];
    if(designated&&(designated.minimum_age!==min||designated.maximum_age!==max||designated.gender_group!==group||!form.has("active")))return "planConflict" as const;
    const { rows } = await tx.query<{ physical_beds:number; default_beds:number; active:boolean }>(
      "SELECT physical_beds,COALESCE(default_usable_beds,physical_beds) AS default_beds,active FROM dorm WHERE id=$1 AND room_kind='camper' FOR UPDATE", [dorm],
    );
    if (!rows.length) return false;
    if((usable !== null && usable > rows[0].physical_beds) || guests! > (usable ?? rows[0].default_beds)) return 'bedCapacity' as const;
    if (rows[0].active && form.has("active")) {
      const dates = (await tx.query<{start:string|null;end:string|null}>(
        "SELECT starts_on::text AS start,ends_on::text AS end FROM camp_week WHERE id=$1",[week],
      )).rows[0];
      if (dates.start && dates.end && await roomConflict(tx,[dorm],dates.start,endOfCampBlock(dates.end),0,null,false)) return "facilityConflict" as const;
    }
    const ids = staff.map(item => item.id);
    const { rows: team } = await tx.query<{id:number;skills:string[];adult:boolean;active:boolean;previous_role:string|null}>(
      `SELECT s.id,s.adult,s.active,COALESCE(s.skills,ARRAY_REMOVE(ARRAY[s.team_role],NULL)) AS skills,
       (SELECT COALESCE(x.assignment_role,s.team_role) FROM weekly_dorm_staff x WHERE x.week_id=$2 AND x.dorm_id=$3 AND x.staff_id=s.id) AS previous_role
       FROM staff_member s WHERE s.id=ANY($1::integer[]) ORDER BY s.id FOR UPDATE`, [ids,week,dorm],
    );
    if (team.length !== staff.length || staff.some(item => {
      const member = team.find(person => person.id === item.id)!;
      return (item.role === "guide" && !member.adult) ||
        (item.role !== member.previous_role && (!member.active || !member.skills.includes(item.role)));
    })) return "staffInvalid" as const;
    const availabilityMap=await staffAvailability(tx,week,ids);
    if(staff.some(item=>team.find(person=>person.id===item.id)?.previous_role!==item.role&&!staffRoleEligible(availabilityMap.get(item.id),item.role,team.find(person=>person.id===item.id)!.adult)))return "staffInvalid" as const;
    const exceptions=staff.filter(item=>team.find(person=>person.id===item.id)?.previous_role!==item.role&&availabilityMap.get(item.id)?.state!=='available').map(item=>({availability:availabilityMap.get(item.id)!,role:item.role}));
    const availabilityOverride={confirmed:form.has('overrideConfirmed'),reason:string(form,'overrideReason')};
    if(exceptions.length&&!availabilityOverrideValid(availabilityOverride))return 'availabilityRequired' as const;
    if ((await tx.query("SELECT 1 FROM weekly_dorm_staff WHERE week_id=$1 AND dorm_id<>$2 AND staff_id=ANY($3::integer[]) LIMIT 1",[week,dorm,ids])).rows.length) return "staffConflict" as const;
    const guides = staff.filter(item => item.role === "guide").length;
    const { rows: occupied } = await tx.query<{count:number; group_conflict:boolean}>(
      `SELECT count(*)::integer AS count,COALESCE(bool_or(r.gender_group<>$3),false) AS group_conflict
       FROM camper_placement p JOIN registration r ON r.id=p.registration_id
       WHERE p.week_id=$1 AND p.dorm_id=$2`,[week,dorm,group],
    );
    if (occupied[0].group_conflict) return "groupConflict" as const;
    // Existing placements must remain within capacity when their team changes.
    if (occupied[0].count && (!form.has("active") || !hasCabinTeam(guides))) return 'occupiedTeam' as const;
    if (occupied[0].count > camperBedCapacity(usable ?? rows[0].default_beds,guests!,guides)) return 'bedCapacity' as const;
    await tx.query(
      `INSERT INTO weekly_dorm(week_id,dorm_id,minimum_age,maximum_age,usable_beds,guest_beds,gender_group,in_service)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT(week_id,dorm_id) DO UPDATE SET minimum_age=excluded.minimum_age,maximum_age=excluded.maximum_age,
         usable_beds=excluded.usable_beds,guest_beds=excluded.guest_beds,gender_group=excluded.gender_group,in_service=excluded.in_service`,
      [week,dorm,min,max,usable,guests,group,form.has("active")],
    );
    await tx.query("DELETE FROM weekly_dorm_staff WHERE week_id=$1 AND dorm_id=$2", [week,dorm]);
    await tx.query("INSERT INTO weekly_dorm_staff(week_id,dorm_id,staff_id,assignment_role) SELECT $1,$2,staff_id,role FROM unnest($3::integer[],$4::text[]) AS team(staff_id,role)", [week,dorm,ids,staff.map(item => item.role)]);
    await recordAvailabilityOverrides(tx,week,exceptions,availabilityOverride,dorm);
    await tx.query("UPDATE camp_week SET cabin_plan_revision=cabin_plan_revision+1 WHERE id=$1",[week]);
    return true;
  });
  const status:DormSaveStatus=saved===true?'saved':saved===false?'invalid':saved;
  const fields=status==='availabilityRequired'?[...(!form.has('overrideConfirmed')?['overrideConfirmed']:[]),...(!string(form,'overrideReason')?['overrideReason']:[])]:status==='staffInvalid'||status==='staffConflict'?['staff']:status==='occupiedTeam'?['staff','active']:status==='bedCapacity'?['usable','guests']:status==='groupConflict'?['group']:[];
  return {status,problems:fields};
  }catch{return {status:'unavailable',problems:[]};}
}

export async function saveDorm(form:FormData) {
  const result=await saveDormResult(form);
  const status=result.status;
  finish(form,['saved','denied','unavailable','availabilityRequired','groupConflict','facilityConflict'].includes(status)?status as 'saved'|'denied'|'unavailable'|'availabilityRequired'|'groupConflict'|'facilityConflict':'invalid');
}

function housingResult(form: FormData, status: "saved"|"invalid"|"unavailable"|"facilityConflict"|"deleted"|"roomInUse"|"denied"): never {
  redirect("/" + localeOf(form) + "/housing?status=" + status);
}

export async function deleteRoom(form: FormData) {
  if (await currentRole() !== "leadership") housingResult(form,"denied");
  const id = integer(form.get("dorm"),1,2147483647);
  if (!id || form.get("confirmDelete") !== "yes") housingResult(form,"invalid");
  let deleted = false;
  try {
    const db = await getDatabase();
    // Foreign keys protect all weekly setup, reservations, assignments and history,
    // including references added concurrently. Never cascade room deletion.
    deleted = (await db.query("DELETE FROM dorm WHERE id=$1 RETURNING id",[id])).rows.length > 0;
  } catch (error) {
    housingResult(form,(error as {code?:string}).code === "23503" ? "roomInUse" : "unavailable");
  }
  housingResult(form,deleted ? "deleted" : "invalid");
}

export async function saveRoom(form: FormData) {
  if (await currentRole() !== "leadership") finish(form,"denied");
  const id = integer(form.get("dorm"),1,2147483647);
  const building = string(form,"building");
  const name = string(form,"name");
  const kind = string(form,"kind");
  const physical = integer(form.get("physical"),1,1000);
  const usable = integer(form.get("usable"),0,physical ?? 0);
  if ((form.has("dorm") && !id) || !building || building.length > 80 || !name || name.length > 80 ||
      (kind !== "camper" && kind !== "hotel") || physical === null || usable === null) housingResult(form,"invalid");
  let saved: boolean | "facilityConflict";
  try {
    const db = await getDatabase();
    saved = await db.transaction(async tx => {
      if (id) {
        const { rows } = await tx.query<{active:boolean}>("SELECT active FROM dorm WHERE id=$1 AND room_kind=$2 FOR UPDATE",[id,kind]);
        if (!rows.length) return false;
        const conflicts = await tx.query(
          `SELECT 1 FROM weekly_dorm wd WHERE wd.dorm_id=$1 AND (wd.usable_beds>$2 OR (wd.usable_beds IS NULL AND
            (wd.guest_beds>$3 OR EXISTS (SELECT 1 FROM camper_placement p WHERE p.week_id=wd.week_id AND p.dorm_id=wd.dorm_id) AND
              wd.guest_beds
              + (SELECT count(*) FROM camper_placement p WHERE p.week_id=wd.week_id AND p.dorm_id=wd.dorm_id)
              + (SELECT count(*) FROM weekly_dorm_staff x WHERE x.week_id=wd.week_id AND x.dorm_id=wd.dorm_id) > $3))) LIMIT 1`,
          [id,physical,usable],
        );
        if (conflicts.rows.length) return false;
        if (!rows[0].active && form.has("active") && kind === "camper") {
          const weeks = await tx.query<{start:string;end:string}>(
            `SELECT w.starts_on::text AS start,w.ends_on::text AS end FROM weekly_dorm wd JOIN camp_week w ON w.id=wd.week_id
             WHERE wd.dorm_id=$1 AND wd.in_service AND w.starts_on IS NOT NULL AND w.ends_on IS NOT NULL`,[id],
          );
          for (const week of weeks.rows) {
            if (await roomConflict(tx,[id],week.start,endOfCampBlock(week.end),0,null,false)) return "facilityConflict" as const;
          }
        }
      }
      const { rows } = await tx.query<{ id:number }>(
        "INSERT INTO building(name) VALUES($1) ON CONFLICT(name) DO UPDATE SET name=excluded.name RETURNING id",[building],
      );
      if (id) await tx.query(
        "UPDATE dorm SET building_id=$1,name=$2,physical_beds=$3,default_usable_beds=$4,active=$5 WHERE id=$6",
        [rows[0].id,name,physical,usable,form.has("active"),id],
      );
      else await tx.query(
        "INSERT INTO dorm(building_id,name,physical_beds,default_usable_beds,active,room_kind) VALUES($1,$2,$3,$4,$5,$6)",
        [rows[0].id,name,physical,usable,form.has("active"),kind],
      );
      return true;
    });
  } catch (error) {
    housingResult(form,(error as {code?:string}).code === "23505" ? "invalid" : "unavailable");
  }
  housingResult(form,saved === "facilityConflict" ? saved : saved ? "saved" : "invalid");
}

export async function saveReadiness(form: FormData) {
  if (await currentRole() !== "leadership") finish(form,"denied");
  const id = integer(form.get("dorm"),1,2147483647);
  const state = string(form,"readiness");
  if (!id || (state !== "ready" && state !== "cleaning")) housingResult(form,"invalid");
  const db = await getDatabase();
  const result = await db.query(
    "UPDATE dorm SET needs_cleaning=$2,readiness_updated_at=CURRENT_TIMESTAMP WHERE id=$1 RETURNING id",
    [id,state === "cleaning"],
  );
  housingResult(form,result.rows.length ? "saved" : "invalid");
}
