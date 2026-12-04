import {rentalEmailSettings} from '../../../../lib/rental-email';
import {rentalPricingCopy} from '../../../../lib/rental-pricing-copy';
import {PriceBreakdown} from '../price-breakdown';
import {rentalPaymentCopy} from '../../../../lib/rental-payment-copy';
import {PaymentSchedule} from '../payment-schedule';
import {DocumentEmail} from '../document-email';
import {rentalQuoteEmail} from '../../../../lib/rental-document-email';
import {RentalOptionsSummary} from '../rental-options-summary';
import {notFound,redirect} from 'next/navigation';
import {getDatabase} from '../../../../lib/database';
import {currentRole} from '../../../../lib/session';
import {isLocale} from '../../../../lib/copy';
import {rentalId,type RentalSnapshot} from '../../../../lib/camp-rentals';
import {rentalText,type RentalWord} from '../../../../lib/camp-rental-copy';
import {ReviewFrame} from '../../intake/review-frame';
import {PrintButton} from '../../intake/print/print-button';
import {MealNeedsSummary} from '../meal-needs-summary';
import {inquiryText} from '../../../../lib/rental-inquiry-copy';
export default async function RentalAgreement({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{rental?:string;version?:string;quote?:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();if(await currentRole()!=='leadership')redirect('/'+locale);
 const q=await searchParams;if(!q.rental||!rentalId.test(q.rental)||!q.version||!/^\d{1,9}$/.test(q.version))notFound();
 const db=await getDatabase(),row=(await db.query<{snapshot:RentalSnapshot;accepted_by:string|null;accepted_on:string|null}>('SELECT snapshot,accepted_by,accepted_on::text FROM rental_agreement WHERE rental_id=$1 AND revision=$2',[q.rental,Number(q.version)])).rows[0];if(!row)notFound();
 const branding=await rentalEmailSettings(db);
 const s=row.snapshot,t=(key:RentalWord)=>rentalText(locale,key),money=(n:number)=>new Intl.NumberFormat(locale==='es'?'es-PA':'en-US',{style:'currency',currency:'USD'}).format(n/100);
 const quote=q.quote==='1',heading=quote?rentalPaymentCopy[locale].quote:t('agreement');
 const state=(await db.query<{state:string}>('SELECT state FROM camp_rental WHERE id=$1',[q.rental])).rows[0].state;
 return <ReviewFrame locale={locale} section={quote?"rentals/quote":"rentals/agreement"} title={heading} rental={q.rental} rentalVersion={q.version} backLink={{href:'/'+locale+'/rentals?rental='+q.rental,label:t('back')}}><div className="no-print"><PrintButton label={t('print')}/></div>
  {s.priced!==false&&<DocumentEmail key={q.rental+':'+q.version} locale={locale} type="quote" logoUrl={branding.logo_url} email={s.customer.email} drafts={{en:rentalQuoteEmail('en',s,q.rental,Number(q.version)),es:rentalQuoteEmail('es',s,q.rental,Number(q.version))}}/>}
  <article className="rental-document"><h2>Palabra de Vida Panamá · {heading}</h2><p>{s.name} · {t('version')} {q.version}<br/>{q.rental}</p>{state==='cancelled'&&<p><strong>{t('cancelled')}</strong></p>}
   <h3>{s.customer.name}</h3><p>{s.customer.address}<br/>{s.customer.contact} · {s.customer.phone} · {s.customer.email}</p>
   <p>{t('start')}: {s.start.replace('T',' ')}<br/>{t('end')}: {s.end.replace('T',' ')}<br/>{t('turnover')}: {s.turnover}</p>
   {s.priced===false?<p>{inquiryText(locale,'awaitingQuote')}</p>:s.pricing?<p>{t('people')}: {s.people} · {s.pricing.package==='overnight'?rentalPricingCopy[locale].nights+': '+s.pricing.nights:rentalPricingCopy[locale].dayVisit}</p>:<p>{t('people')}: {s.people} × {t('days')}: {s.days} × {t('rate')}: {money(s.rate)} = {money(s.people*s.days*s.rate)}</p>}{!s.pricing&&<p>{t('billing')}</p>}
   <PriceBreakdown locale={locale} pricing={s.pricing}/>
   <h3>{t('rooms')}</h3><ul>{s.rooms.map(r=><li key={r.id}>{r.name} · {t('beds')}: {r.beds}</li>)}</ul><p>{t('help').split('. ').slice(0,2).join('. ')}.</p>
<RentalOptionsSummary locale={locale} lodging={s.lodging} services={s.serviceChoices} rooms={s.rooms}/>   <h3>{t('services')}</h3><p className="rental-prewrap">{s.services||'—'}</p><h3>{t('terms')}</h3><p className="rental-prewrap">{s.terms||'—'}</p>
   {s.meals.length>0&&<><h3>{t('meals')}</h3><table className="roster-table"><thead><tr><th>{t('day')}</th><th>{t('meal')}</th><th>{t('portions')}</th><th>{t('mealRate')}</th><th>{t('total')}</th></tr></thead><tbody>{s.meals.map(m=><tr key={m.day+m.meal}><td>{m.day}</td><td>{t(m.meal)}</td><td>{m.portions}<MealNeedsSummary locale={locale} needs={m.needs} portions={m.portions}/></td><td>{money(m.unit_cents)}</td><td>{money(m.portions*m.unit_cents)}</td></tr>)}</tbody></table></>}
   <p><strong>{t('total')}: {s.priced===false?inquiryText(locale,'awaitingQuote'):money(s.total)}</strong></p><p>{row.accepted_by?t('accepted')+': '+row.accepted_by+' · '+row.accepted_on:t('pendingAcceptance')}</p>
   {s.priced!==false&&s.paymentSchedule&&<PaymentSchedule locale={locale} schedule={s.paymentSchedule} progress={s.paymentAtQuote}/>}
   {!quote&&<><p>{t('signature')}: _____________________________________</p><p>{t('campSignature')}: _____________________________________</p><p>{t('day')}: ____________________</p></>}
  </article>
 </ReviewFrame>;
}
