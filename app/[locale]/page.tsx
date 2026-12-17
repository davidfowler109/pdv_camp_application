import { demoLoginEnabled } from "../../lib/access-config";
import {FacilityDateSummary} from "./facility-date-summary";
import {WeekCouponSelector,type TemplateOption} from './intake/scholarships/coupon-controls';
import {couponTemplateColumns} from '../../lib/scholarship-coupons';
import { cabinPlanningCopy } from "../../lib/cabin-planning-copy";
import { staffAvailability,staffRoleEligible,type StaffAvailability } from "../../lib/staff-availability";
import { staffAvailabilityCopy } from "../../lib/staff-availability-copy";
import { AvailabilityOverrideFields } from "./staff/availability-fields";
import {DormSaveForm} from "./dorm-save-form";
import { AppForm } from "./app-form";
import Image from "next/image";
import Link from "./app-link";
import { campTransportCopy } from "../../lib/camp-transport-copy";
import { StaffNav } from "./staff-nav";
import { campWeekOptions } from "../../lib/camp-week";
import { WeekSelector } from "./week-selector";
import { DateRangeFields } from "./date-range-fields";
import { reviewCopy, formatMoney } from "../../lib/review-copy";
import { registrationCopy } from "../../lib/registration-copy";
import { notFound, redirect } from "next/navigation";
import { campPaymentCopy } from "../../lib/camp-payment-copy";
import { changeLanguage, login, logout, saveDormResult, saveWeek } from "./actions";
import { copy, isLocale, type Locale } from "../../lib/copy";
import { getDatabase } from "../../lib/database";
import { facilitiesCopy } from "../../lib/facilities-copy";
import { housingCopy } from "../../lib/housing-copy";
import { availability, camperBedCapacity, integer } from "../../lib/housing";
import { currentRole, roles } from "../../lib/session";

type Week = { coupon_template_id:string|null; cabin_age_group_size:number; id: number; name: string; minimum_age: number; maximum_age: number|null; capacity: number; fee_cents: number | null; early_bird_cents:number|null; early_deadline:string|null; award_limit: number; start: string|null; end: string|null };
type Staff = { id: number; name: string; skills:string[]; active:boolean; adult: boolean; cabin_ids:number[];availability?:StaffAvailability };
type Dorm = {
  id: number; name: string; building: string; physical_beds: number; usable_beds: number; override_beds: number|null; active:boolean; needs_cleaning:boolean; configured:boolean;
  guest_beds: number; occupants: number; minimum_age: number; maximum_age: number|null; gender_group: "female" | "male" | null;
  in_service: boolean; staff_slots: string[];
};

type CabinPlanningTarget = {group:"female"|"male";min:number;max:number};

function DormForm({ locale, week, staff, dorm, target }: { locale: Locale; week: Week; staff: Staff[]; dorm: Dorm; target?:CabinPlanningTarget }) {
  const t = copy[locale], h = housingCopy[locale];
  const a=staffAvailabilityCopy[locale];
  const eligible=staff.filter(member=>dorm.staff_slots.includes('guide:'+member.id)||(member.active&&member.cabin_ids.every(id=>id===dorm.id)&&member.skills.includes('guide')&&staffRoleEligible(member.availability,'guide',member.adult)));
  const choice=(member:Staff)=><label className="check" key={member.id}><input type="checkbox" name="staff" data-availability-exception={!dorm.staff_slots.includes('guide:'+member.id)&&member.availability?.state!=='available'?'true':undefined} value={'guide:'+member.id} defaultChecked={dorm.staff_slots.includes('guide:'+member.id)}/>{member.name}{member.availability?.state!=='available'&&<span className="badge warn">{a[member.availability?.state??'unknown']}</span>}</label>;
  return <DormSaveForm locale={locale} action={saveDormResult}>
    <input type="hidden" name="locale" value={locale} />
    <input type="hidden" name="week" value={week.id} />
    <input type="hidden" name="dorm" value={dorm.id} />
    <div className="grid">
      <label>{housingCopy[locale].weeklyBeds}<input type="number" name="usable" min={0} max={dorm.physical_beds} defaultValue={dorm.override_beds ?? ""} /></label>
      <label>{t.guests}<input type="number" name="guests" min={0} max={1000} defaultValue={dorm?.guest_beds ?? 0} required /></label>
      <label>{t.group}<select name="group" defaultValue={dorm?.gender_group ?? target?.group ?? ""} required>
        <option value="" disabled>—</option><option value="female">{t.female}</option><option value="male">{t.male}</option>
      </select></label>
      <label>{t.min}<input type="number" name="min" min={7} max={18} defaultValue={dorm?.minimum_age ?? target?.min ?? week.minimum_age} required /></label>
      <label><span>{t.max} <small>{h.openAge}</small></span><input type="number" name="max" min={7} max={18} defaultValue={(dorm.configured ? dorm.maximum_age : target?.max ?? week.maximum_age) ?? ""} /></label>
    </div>
    <label className="check"><input type="checkbox" name="active" defaultChecked={dorm?.in_service ?? true} />{t.active}</label>
    <fieldset><legend>{t.guides}</legend>{eligible.filter(member=>dorm.staff_slots.includes('guide:'+member.id)||member.availability?.state==='available').map(choice)}</fieldset>
    {eligible.some(member=>!dorm.staff_slots.includes('guide:'+member.id)&&member.availability?.state!=='available')&&<details><summary>{a.override}</summary>
      <fieldset><legend>{t.guides}</legend>{eligible.filter(member=>!dorm.staff_slots.includes('guide:'+member.id)&&member.availability?.state!=='available').map(choice)}</fieldset>
      <AvailabilityOverrideFields locale={locale} required={false}/>
    </details>}
    <button>{t.saveDorm}</button>
  </DormSaveForm>;
}

function WeekForm({ locale, week }: { locale:Locale; week?:Week }) {
  const t = copy[locale], h = housingCopy[locale], review = reviewCopy[locale];
  return <AppForm action={saveWeek}>
    <input type="hidden" name="locale" value={locale} />
    {week && <input type="hidden" name="week" value={week.id} />}
    <div className="grid">
      <label>{t.label}<input name="name" defaultValue={week?.name} maxLength={80} required /></label>
      <DateRangeFields key={week?.id ?? "new"} startLabel={h.start} endLabel={h.end}
        start={week?.start ?? ""} end={week?.end ?? ""} required={!week} />
      <label>{t.min}<input name="min" type="number" min={7} max={18} defaultValue={week?.minimum_age} required /></label>
      <label><span>{t.max} <small>{h.openAge}</small></span><input name="max" type="number" min={7} max={18} defaultValue={week?.maximum_age ?? ""} /></label>
      <label>{cabinPlanningCopy[locale].setting}<select name="cabinGroupSize" aria-describedby={"cabin-age-help-"+(week?.id ?? "new")} defaultValue={week?.cabin_age_group_size ?? 2}>{[1,2,3].map(size=><option key={size} value={size}>{size}</option>)}</select></label>
      <label>{t.capacity}<input name="capacity" type="number" min={1} max={250} defaultValue={week?.capacity ?? 250} required /></label>
      <label>{review.fee}<input name="fee" inputMode="decimal" defaultValue={((week?.fee_cents ?? 8000)/100).toFixed(2)} required /></label>
      <label>{campPaymentCopy[locale].earlyPrice}<input name="earlyPrice" inputMode="decimal" defaultValue={week?.early_bird_cents == null ? "" : (week.early_bird_cents/100).toFixed(2)} /></label>
      <label>{campPaymentCopy[locale].earlyDeadline}<input name="earlyDeadline" type="date" defaultValue={week?.early_deadline ?? ""} /></label>
      <label>{review.limit}<input id={week ? "scholarship-limit" : undefined} name="awardLimit" type="number" min={0} max={250} defaultValue={week?.award_limit ?? 0} required /></label>
    </div><FacilityDateSummary key={week?.id ?? "new"} locale={locale} id={week?String(week.id):undefined} kind="camp" wholeDays/><p className="muted" id={"cabin-age-help-"+(week?.id ?? "new")}>{cabinPlanningCopy[locale].help}</p><p className="muted">{campPaymentCopy[locale].earlyHelp}</p><button>{week ? t.saveWeek : h.newWeek}</button>
  </AppForm>;
}

export default async function Page({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ status?: string; week?: string;planningGroup?:string;planningMin?:string;planningMax?:string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { status, week: requestedWeek,planningGroup,planningMin,planningMax } = await searchParams;
  const t = copy[locale];
  const role = await currentRole();
  if (role === "health" || role === "kitchen") redirect("/"+locale+"/health");
  const editable = role === "leadership";
  const review = reviewCopy[locale];
  const h = housingCopy[locale];
  let week: Week | undefined;
  let availableWeeks: Week[] = [];
  let dorms: Dorm[] = [];
  let staff: Staff[] = [];
  let couponTemplates:TemplateOption[]=[];

  if (editable || role === "registration") {
    try {
      const db = await getDatabase();
      couponTemplates=(await db.query<TemplateOption>('SELECT '+couponTemplateColumns+' FROM scholarship_coupon_template ORDER BY created_at DESC,id')).rows;
      const weeks = await db.query<Week>("SELECT *,starts_on::text AS start,ends_on::text AS end,early_bird_ends_on::text AS early_deadline FROM camp_week ORDER BY starts_on NULLS LAST,id");
      if (weeks.rows.length) {
        availableWeeks = weeks.rows;
        const selected = availableWeeks.find(item => String(item.id) === requestedWeek) ?? availableWeeks[0];
        const [housing, members] = await Promise.all([
          db.query<Dorm>(`SELECT d.id,d.name,b.name AS building,d.physical_beds,d.active,d.needs_cleaning,(wd.dorm_id IS NOT NULL) AS configured,
            COALESCE(wd.usable_beds,d.default_usable_beds,d.physical_beds) AS usable_beds,wd.usable_beds AS override_beds,
            COALESCE(wd.guest_beds,0) AS guest_beds,
            (SELECT count(*)::integer FROM camper_placement p WHERE p.week_id=$1 AND p.dorm_id=d.id) AS occupants,wd.minimum_age,wd.maximum_age,wd.gender_group,COALESCE(wd.in_service,true) AS in_service,
            ARRAY(SELECT COALESCE(x.assignment_role,s.team_role) || ':' || s.id FROM weekly_dorm_staff x JOIN staff_member s ON s.id=x.staff_id WHERE x.week_id=wd.week_id AND x.dorm_id=d.id ORDER BY s.id) AS staff_slots
            FROM dorm d JOIN building b ON b.id=d.building_id LEFT JOIN weekly_dorm wd ON wd.dorm_id=d.id AND wd.week_id=$1
            WHERE d.room_kind='camper' ORDER BY b.name,d.name`, [selected.id]),
          db.query<Staff>(`SELECT s.id,s.name,s.adult,s.active,COALESCE(s.skills,ARRAY_REMOVE(ARRAY[s.team_role],NULL)) AS skills,
            ARRAY(SELECT x.dorm_id FROM weekly_dorm_staff x WHERE x.week_id=$1 AND x.staff_id=s.id) AS cabin_ids
            FROM staff_member s ORDER BY s.name,s.id`, [selected.id]),
        ]);
        week = selected;
        dorms = housing.rows;
        const availabilityMap=await staffAvailability(db,selected.id);
        staff = members.rows.map(member=>({...member,availability:availabilityMap.get(member.id)}));
      }
    } catch (error) {
      console.error("Pilot database unavailable", error instanceof Error ? error.name : "Unknown error");
    }
  }

  const targetMin=integer(planningMin ?? null,7,18),targetMax=integer(planningMax ?? null,7,18);
  const target:CabinPlanningTarget|undefined=week && (planningGroup==="female"||planningGroup==="male") && targetMin!==null && targetMax!==null && targetMin>=week.minimum_age && targetMax>=targetMin && (week.maximum_age===null||targetMax<=week.maximum_age) && targetMax-targetMin+1<=week.cabin_age_group_size ? {group:planningGroup,min:targetMin,max:targetMax} : undefined;

  return <>
    <header><div>
      <div className="brand"><Image src="/palabra-de-vida.png" width={118} height={54} alt="Palabra de Vida Panamá" /><small>{t.pilot}</small></div>
      <div className="actions">
        <AppForm action={changeLanguage}><input type="hidden" name="locale" value={locale === "es" ? "en" : "es"} />{week && <input type="hidden" name="week" value={week.id} />}<button lang={locale === "es" ? "en" : "es"}>{t.switch}</button></AppForm>
        {role && <AppForm action={logout}><input type="hidden" name="locale" value={locale} /><button>{t.logout}</button></AppForm>}
      </div>
    </div></header>
    <main>
      {(editable || role === "registration") && <StaffNav locale={locale} active="week" week={week?.id} />}
      <h1>{t.title}</h1><p className="muted">{t.subtitle}</p>
      {editable && <section className="card"><details open={!week}><summary>{h.newWeek}</summary><WeekForm locale={locale} /></details></section>}
      {!role && <p><Link href={"/" + locale + "/register"}>{registrationCopy[locale].title}</Link></p>}
      {status === "saved" && <p role="status" className="notice">{t.saved}</p>}
      {status === "cabinPlanConflict" && <p role="alert" className="notice">{cabinPlanningCopy[locale].weekConflict}</p>}
      {status === "facilityConflict" && <p role="alert" className="notice">{facilitiesCopy[locale].weekConflict}</p>}
      {status === "groupConflict" && <p role="alert" className="notice">{h.groupConflict}</p>}
      {status === "availabilityRequired" && <p role="alert" className="notice">{staffAvailabilityCopy[locale].availabilityRequired}</p>}
      {status === "invalid" && <p role="alert" className="notice">{t.invalid}</p>}
      {status === "denied" && <p role="alert" className="notice">{t.denied}</p>}
      {status === "unavailable" && <p role="alert" className="notice">{t.unavailable}</p>}
      {!role ? <section className="card">
        <h2>{t.access}</h2>
        {demoLoginEnabled() ? <AppForm action={login}>
          <input type="hidden" name="locale" value={locale} />
          <div className="grid">
            <label>{t.role}<select name="role">{roles.map(item => <option value={item} key={item}>{t[item]}</option>)}</select></label>
            <label>{t.password}<input name="password" type="password" autoComplete="current-password" required /></label>
          </div>
          <button>{t.login}</button>
        </AppForm> : <p><a href={"/.auth/login/aad?post_login_redirect_uri=/"+locale}>{locale === "es" ? "Iniciar sesión con Microsoft" : "Sign in with Microsoft"}</a></p>}
      </section> : role === "guide" ? <p>{t.denied}</p> : !week ? <p role="alert">{t.unavailable}</p> : <>
        <section className="card">
          <h2>{t.week}</h2>{editable&&<p><Link className="action-link secondary" href={"/"+locale+"/transport?week="+week.id}>{campTransportCopy[locale].title}</Link></p>}
          {availableWeeks.length > 1 && <WeekSelector key={"week-selector-" + week.id} weeks={campWeekOptions(availableWeeks,locale)}
            selected={week.id} label={t.week} submitLabel={locale === "en" ? "View week" : "Ver semana"} />}
          <p>{week.name} · {t.capacity} {week.capacity} · {review.fee}: {week.fee_cents === null ? review.noFee : formatMoney(week.fee_cents,locale)}</p>
          {!editable ? <p>{t.reader}</p> : <WeekForm key={"week-form-" + week.id} locale={locale} week={week} />}
          {editable&&<WeekCouponSelector key={'coupon-'+week.id} locale={locale} week={week.id} selected={week.coupon_template_id} templates={couponTemplates}/>}
        </section>
        <p><Link className="action-link secondary" href={"/"+locale+"/intake/cabin-planning?week="+week.id+"&from=week"}>{cabinPlanningCopy[locale].title}</Link></p>
        <h2 id="weekly-dorm-setup">{h.weeklyTeam}</h2>
        {target && <p className="notice">{cabinPlanningCopy[locale].configure}: <strong>{target.group==="female"?cabinPlanningCopy[locale].girls:cabinPlanningCopy[locale].boys} · {target.min}–{target.max}</strong>. {cabinPlanningCopy[locale].targetHelp}</p>}
        <div className="dorms">{dorms.map(dorm => {
          const guides = staff.filter(member => member.adult && dorm.staff_slots.includes("guide:"+member.id));
          const beds = Math.max(0,camperBedCapacity(dorm.usable_beds, dorm.guest_beds, guides.length) - dorm.occupants);
          const state = availability(dorm.active && dorm.in_service, beds, guides.length);
          const stateLabel = t[state];
          return <section className="card" key={dorm.id}>
            <h3>{dorm.name}</h3><p className="muted">{dorm.building} · {dorm.gender_group ? t[dorm.gender_group] + " · " + (dorm.maximum_age === null ? dorm.minimum_age + "+" : dorm.minimum_age + "–" + dorm.maximum_age) : h.unset}</p>
            <span className={state === "ready" && !dorm.needs_cleaning ? "badge" : "badge warn"}>{state !== "closed" && dorm.needs_cleaning ? h.cleaning : stateLabel}</span>
            <p>{t.open}: {beds}<br />{t.usable}: {dorm.usable_beds} · {t.guests}: {dorm.guest_beds}<br />{t.guides}: {guides.map(person => person.name).join(", ") || "—"}</p>
            {guides.some(member=>member.availability?.state!=='available')&&<p className="notice">{guides.filter(member=>member.availability?.state!=='available').map(member=>member.name+': '+staffAvailabilityCopy[locale][member.availability?.state??'unknown']).join(' · ')}</p>}
            {editable && <details><summary>{h.configure}</summary><DormForm key={week.id+":"+dorm.id} locale={locale} week={week!} staff={staff} dorm={dorm} target={target} /></details>}
          </section>;
        })}</div>

      </>}
    </main>
  </>;
}
