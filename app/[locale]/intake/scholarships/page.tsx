import {AwardFields} from './award-fields';
import {BatchCouponControls,type TemplateOption,type PackageOption} from './coupon-controls';
import {couponCopy} from '../../../../lib/coupon-copy';
import {couponTemplateColumns} from '../../../../lib/scholarship-coupons';
import {scholarshipEmail} from '../../../../lib/scholarship-email';
import {camperCost,type ScholarshipFee} from '../../../../lib/scholarship-pricing';
import {panamaDate} from '../../../../lib/registration';
import { AppForm } from "../../app-form";
import Link from "../../app-link";
import { WeekSelector } from "../../week-selector";
import { randomUUID } from "node:crypto";
import { campWeekOptions, type CampWeekOption } from "../../../../lib/camp-week";
import { getDatabase } from "../../../../lib/database";
import { scholarshipDistributorRoles } from "../../../../lib/review";
import { scholarshipCopy } from "../../../../lib/scholarship-copy";
import { formatMoney, reviewCopy } from "../../../../lib/review-copy";
import { manageScholarships } from "../../review-actions";
import { requireReview, ReviewFrame } from "../review-frame";

type Week = CampWeekOption & { award_limit:number; season_year:number|null; fee_cents:number|null };
type Code = {
  batch_id:string; code:string; distributor:string; distributor_role:typeof scholarshipDistributorRoles[number]; issued_at:Date;
  distributor_email:string|null; instructions:string|null; expires_on:string|null; fee_snapshot:ScholarshipFee[]|null;
  value_cents:number; redeemed_at:Date|null; camper:string|null; redeemed_week:string|null;
};

export default async function Page({ params, searchParams }: {
  params:Promise<{locale:string}>; searchParams:Promise<{status?:string;week?:string;scope?:string;batch?:string}>;
}) {
  const { locale, role } = await requireReview((await params).locale);
  const { status, week:requested, scope, batch:issuedBatch } = await searchParams;
  const db = await getDatabase();
  const couponTemplates=(await db.query<TemplateOption>('SELECT '+couponTemplateColumns+' FROM scholarship_coupon_template ORDER BY created_at DESC,id')).rows;
  const weeks = (await db.query<Week>("SELECT id,name,starts_on::text AS start,ends_on::text AS end,award_limit,fee_cents,EXTRACT(YEAR FROM starts_on)::integer AS season_year FROM camp_week ORDER BY id")).rows;
  const week = weeks.find(item => String(item.id) === requested) ?? weeks[0];
  const t = reviewCopy[locale], s = scholarshipCopy[locale];
  const season = scope === "season" ? week?.season_year : null;
  const today=panamaDate();
  const fees:ScholarshipFee[]=weeks.filter(w=>season?w.season_year===season:w.id===week?.id).map(w=>({week:w.id,name:w.name,fee:w.fee_cents}));
  const scopeName = season ? s.seasonName(season) : week?.name ?? "";
  const scopeLink = "/"+locale+"/intake/scholarships?week="+week?.id;
  const limit = season ? (await db.query<{award_limit:number}>(
    "SELECT award_limit FROM scholarship_season WHERE year=$1",[season],
  )).rows[0]?.award_limit ?? 0 : week?.award_limit ?? 0;
  const codes = week ? (await db.query<Code>(
    `SELECT c.batch_id,c.code,b.distributor,b.distributor_role,b.distributor_email,b.instructions,b.expires_on::text,b.fee_snapshot,b.issued_at,
       c.value_cents,c.redeemed_at,r.first_name || ' ' || r.last_name AS camper,w.name AS redeemed_week
     FROM scholarship_code c JOIN scholarship_batch b ON b.id=c.batch_id
     LEFT JOIN registration r ON r.id=c.registration_id LEFT JOIN camp_week w ON w.id=r.week_id
     WHERE b.week_id=$1 OR b.season_year=$2 ORDER BY b.issued_at DESC,b.id,c.redeemed_at DESC NULLS LAST`,
    [season ? null : week.id,season ?? null],
  )).rows : [];
  const batches = new Map<string,{issued:Code;available:Code[];redeemed:Code[];expired:Code[]}>();
  for (const code of codes) {
    let batch = batches.get(code.batch_id);
    if (!batch) {
      batch = {issued:code,available:[],redeemed:[],expired:[]};
      batches.set(code.batch_id,batch);
    }
    if (code.redeemed_at) batch.redeemed.push(code);
    else if(code.expires_on&&code.expires_on<today)batch.expired.push(code);
    else batch.available.push(code);
  }
  const date = new Intl.DateTimeFormat(locale === "es" ? "es-PA" : "en-US", {
    dateStyle:"medium", timeStyle:"short", timeZone:"America/Panama",
  });
  const remaining = Math.max(0,limit-codes.length);
  const couponPackages=codes.length?(await db.query<PackageOption&{batch_id:string}>(`SELECT p.id,p.batch_id,p.created_at::text,t.name AS template_name,t.version,p.snapshot->>'locale' AS locale FROM scholarship_coupon_package p JOIN scholarship_coupon_template t ON t.id=p.template_id WHERE p.batch_id=ANY($1::uuid[]) ORDER BY p.created_at DESC`,[[...batches.keys()]])).rows:[];
  function emailDraft(issued:Code,available:Code[]) {
    if (!issued.distributor_email || !available.length) return null;
    const body = scholarshipEmail(locale,scopeName,issued,available,fees);
    const recipient = encodeURIComponent(issued.distributor_email).replace("%40","@");
    const draft = "mailto:"+recipient+"?subject="+encodeURIComponent(s.subject);
    const fullDraft = draft+"&body="+encodeURIComponent(body);
    if (fullDraft.length <= 1800) return <p><a className="action-link secondary" href={fullDraft}>{s.emailCodes}</a></p>;
    return <details open={issued.batch_id === issuedBatch}>
      <summary>{s.emailCodes}</summary>
      <p><a href={draft}>{s.openDraft}</a></p>
      <label>{s.copyDraft}<textarea rows={7} readOnly value={body} /></label>
    </details>;
  }
  return <ReviewFrame locale={locale} week={week?.id} scholarshipSeason={Boolean(season)}
    section="intake/scholarships" title={t.scholarships} status={status}>
    <p><Link className="action-link secondary" href={'/'+locale+'/intake/scholarships/templates'}>{couponCopy[locale].manage}</Link></p>
    {week && <>
      {status === "seasonLimitError" && <p className="notice" role="alert">{s.seasonLimitError}</p>}
      <section className="card"><h2>{scopeName}</h2>
        <WeekSelector key={week.id} weeks={campWeekOptions(weeks,locale)} selected={week.id}
          label={locale === "en" ? "Camp week" : "Semana de campamento"} submitLabel={locale === "en" ? "View week" : "Ver semana"}>
          {season && <input type="hidden" name="scope" value="season" />}
        </WeekSelector>
        {week.season_year && <p className="actions">
          <Link className={season ? "action-link secondary" : "action-link"} href={scopeLink} aria-current={!season ? "page" : undefined}>{s.weekCodes}</Link>
          <Link className={season ? "action-link" : "action-link secondary"} href={scopeLink+"&scope=season"} aria-current={season ? "page" : undefined}>{s.seasonCodes}</Link>
        </p>}
        {season && <p>{s.seasonHelp}</p>}
        <p>{t.allocated}: {codes.length} / {limit} · <strong>{t.remaining}: {remaining}</strong></p>
        {season && role === "leadership" && <AppForm action={manageScholarships}>
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="week" value={week.id} />
          <input type="hidden" name="scope" value="season" /><input type="hidden" name="operation" value="seasonLimit" />
          <label>{s.seasonLimit}<input type="number" name="limit" min={0} max={10000} defaultValue={limit} required /></label>
          <button>{s.saveLimit}</button>
        </AppForm>}
        {!season && role === "leadership" && <Link href={"/"+locale+"?week="+week.id+"#scholarship-limit"}>{locale === "en" ? "Change weekly scholarship limit" : "Cambiar el límite semanal de becas"}</Link>}
      </section>
      <section className="card"><h2>{t.issue}</h2>
        {remaining === 0 ? <p>{season ? s.noSeasonAwards : t.noAwards}</p> : <AppForm action={manageScholarships}>
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="week" value={week.id} />
          <input type="hidden" name="operation" value="issue" />
          {season && <input type="hidden" name="scope" value="season" />}
          <input type="hidden" name="batchId" value={randomUUID()} />
          <div className="grid">
            <label>{t.distributor}<input name="distributor" maxLength={100} required /></label>
            <label>{t.distributorRole}<select name="distributorRole" defaultValue="" required><option value="">—</option>{scholarshipDistributorRoles.map(role => <option value={role} key={role}>{t[role]}</option>)}</select></label>
            <label>{t.count}<input name="count" type="number" min="1" max={Math.min(remaining,999)} required /></label>
            <AwardFields locale={locale} fees={fees} />
            <label>{s.expiration}<input type="date" name="expiresOn" min={today} required /></label>
            <label>{t.actor}<input name="actor" maxLength={100} required /></label>
            <label>{s.email}<input name="email" type="email" maxLength={254} /></label>
          </div>
          <p className="muted">{fees.map((f,index)=><span key={f.week}>{index?' · ':''}{fees.length>1?f.name+' · ':''}{s.campFee}: {f.fee===null?t.noFee:formatMoney(f.fee,locale)}</span>)}</p>
          <p className="muted">{s.costHelp}</p>
          <p className="muted">{s.expirationHelp}</p>
          <label>{s.instructions}<textarea name="instructions" maxLength={1000} rows={3} /></label>
          <button>{t.issue}</button>
        </AppForm>}
      </section>
      {[...batches.values()].map(({issued,available,redeemed,expired}) => <section className="card" key={issued.batch_id} id={"batch-"+issued.batch_id}>
        <h2>{issued.distributor} ({t[issued.distributor_role]})</h2>
        <p className="muted">{t.issuedOn} {date.format(issued.issued_at)}</p>
        <p>{s.expiration}: {issued.expires_on??s.noExpiration}</p>
        <div>{(issued.fee_snapshot??fees).map(f=>{const amount=camperCost(f.fee,issued.value_cents);return <p key={f.week}>{(issued.fee_snapshot??fees).length>1?f.name+' · ':''}{s.camperCost}: {amount===null?s.costUnknown:formatMoney(amount,locale)}</p>;})}</div>
        {issued.distributor_email && <p>{issued.distributor_email}</p>}
        {issued.instructions && <p className="scholarship-instructions">{issued.instructions}</p>}
        {emailDraft(issued,available)}
        <BatchCouponControls locale={locale} batch={issued.batch_id} season={Boolean(season)} templates={couponTemplates} packages={couponPackages.filter(p=>p.batch_id===issued.batch_id)}/>
        <h3>{t.availableToRedeem} ({available.length})</h3>
        {available.length > 0 && <ul>{available.map(code => <li key={code.code}>
          <code>{code.code}</code> · {formatMoney(code.value_cents,locale)}
        </li>)}</ul>}
        {expired.length>0&&<details><summary>{s.expired} ({expired.length})</summary><ul>{expired.map(code=><li key={code.code}><code>{code.code}</code></li>)}</ul></details>}
        {redeemed.length > 0 ? <details>
          <summary>{t.redeemedCodes} ({redeemed.length})</summary>
          <ul>{redeemed.map(code => <li key={code.code}>
            <code>{code.code}</code> · {formatMoney(code.value_cents,locale)}
            {code.camper && " · "+code.camper}
            {season && code.redeemed_week && " · "+s.redeemedIn+" "+code.redeemed_week}
            {code.redeemed_at && " · "+date.format(code.redeemed_at)}
          </li>)}</ul>
        </details> : <p>{t.redeemedCodes} (0)</p>}
      </section>)}
    </>}
  </ReviewFrame>;
}
