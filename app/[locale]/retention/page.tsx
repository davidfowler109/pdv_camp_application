import {notFound,redirect} from 'next/navigation';
import {isLocale} from '../../../lib/copy';
import {currentRole} from '../../../lib/session';
import {getDatabase} from '../../../lib/database';
import {panamaDate} from '../../../lib/registration';
import {retentionPreview,validRetentionDate} from '../../../lib/retention-preview';
import {retentionCopy} from '../../../lib/retention-copy';
import {StaffNav} from '../staff-nav';
import {CamperCleanupPanel} from './cleanup-panel';
import {AppForm} from '../app-form';

export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function Retention({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{asOf?:string}>}){
  const {locale}=await params;if(!isLocale(locale))notFound();
  if(await currentRole()!=='leadership')redirect('/'+locale);
  const t=retentionCopy[locale],requested=(await searchParams).asOf;
  const invalid=requested!==undefined&&!validRetentionDate(requested);
  const asOf=requested&&!invalid?requested:panamaDate();
  const report=invalid?null:await retentionPreview(await getDatabase(),asOf);
  const weeks=invalid?[]:(await (await getDatabase()).query<{id:number;name:string}>('SELECT id,name FROM camp_week ORDER BY ends_on NULLS LAST,id')).rows;
  const dates=new Intl.DateTimeFormat(locale==='es'?'es-PA':'en-US',{dateStyle:'medium',timeZone:'UTC'});
  const date=(value:string|null)=>value?dates.format(new Date(value+'T00:00:00Z')):t.noDate;
  return <main className="retention-report"><StaffNav locale={locale} active="retention"/>
    <h1>{t.title}</h1><p className="notice">{t.intro}</p>
    <AppForm action={'/'+locale+'/retention'} method="get"><label>{t.date}<input type="date" name="asOf" required min="2000-01-01" max="2099-12-31" defaultValue={asOf}/></label><button>{t.show}</button></AppForm>
    {invalid&&<p role="alert">{t.invalid}</p>}
    <section className="card"><h2>{t.schedule}</h2><p>{t.rule}</p><p>{t.details}</p><p>{t.forms}</p>
      {report&&<><p className="muted">{t.scroll}</p><div className="roster-scroll" role="region" tabIndex={0} aria-label={t.schedule}><table className="retention-weeks"><thead><tr>{t.headers.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{report.weeks.map(w=><tr key={w.week_id}>
        <th scope="row">{w.name}</th><td>{date(w.ends_on)}</td><td>{date(w.reduce_on)}</td><td>{date(w.anonymize_on)}</td>
        {[w.registrations,w.reduce_candidates,w.anonymize_candidates,w.signed_forms_due,w.insurance_due,w.unresolved_arrivals,w.payment_dependencies].map((n,i)=><td key={i}>{n}</td>)}
      </tr>)}</tbody></table></div></>}
      {report&&!report.weeks.length&&<p>{t.empty}</p>}
    </section>
    <section className="card"><h2>{t.warnings}</h2><p>{t.warning}</p></section>
    <section className="card"><h2>{t.policies}</h2><p>{t.policyHelp}</p>
      {report&&<table><thead><tr><th>{t.category}</th><th>{t.count}</th><th>{t.status}</th></tr></thead><tbody>{report.inventory.map(row=><tr key={row.category}><th scope="row">{t.categories[row.category as keyof typeof t.categories]}</th><td>{row.records}</td><td>{t.policyNeeded}</td></tr>)}</tbody></table>}
    </section>
    <CamperCleanupPanel locale={locale} today={panamaDate()} weeks={weeks}/>
    <section className="card"><h2>{t.outside}</h2><p>{t.outsideHelp}</p></section>
  </main>;
}
