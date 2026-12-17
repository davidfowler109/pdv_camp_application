import { publicFormsEnabled } from "../../../../../lib/access-config";
import {PriceBreakdown} from '../../price-breakdown';
import {PaymentSchedule} from '../../payment-schedule';
import {rentalOptionsCopy} from '../../../../../lib/rental-options-copy';
import {RentalOptionsSummary} from '../../rental-options-summary';
import type {RentalLodging,RentalServiceChoices} from '../../../../../lib/rental-options';
import {notFound} from 'next/navigation';
import Link from '../../../app-link';
import {getDatabase} from '../../../../../lib/database';
import {isLocale} from '../../../../../lib/copy';
import {inquiryText,type InquiryWord} from '../../../../../lib/rental-inquiry-copy';
import {rentalText,type RentalWord} from '../../../../../lib/camp-rental-copy';
import {publicRentalInquiry} from '../../../../../lib/rental-inquiries';
import type {RentalMeal} from '../../../../../lib/camp-rentals';
import {PublicRegistrationHeader} from '../../../public-registration-header';
import {MealNeedsSummary} from '../../meal-needs-summary';
import {InquiryLink} from '../../inquiry-tools';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer' as const};
export default async function InquiryAcknowledgment({params}:{params:Promise<{locale:string;token:string}>}){
 const {locale,token}=await params;if(!isLocale(locale)||!publicFormsEnabled())notFound();const db=await getDatabase(),inquiry=await publicRentalInquiry(db,token);if(!inquiry)notFound();
 const t=(key:InquiryWord)=>inquiryText(locale,key),r=(key:RentalWord)=>rentalText(locale,key),original=inquiry.request,q=inquiry.quote,money=(n:number)=>new Intl.NumberFormat(locale==='es'?'es-PA':'en-US',{style:'currency',currency:'USD'}).format(n/100);
 return <div className="public-registration"><PublicRegistrationHeader><Link href={'/'+(locale==='en'?'es':'en')+'/rentals/inquiry/'+token}>{locale==='en'?'Español':'English'}</Link></PublicRegistrationHeader><main><h1>{t('thanks')}</h1><p>{t('requestOnly')}</p><p>{t('privateHelp')}</p><InquiryLink locale={locale} path={'/rentals/inquiry/'+token} privateLink/>
  <section className="card"><h2>{t('requested')}</h2><p><strong>{String(original.organization)}</strong><br/>{String(original.name)}</p><p>{t('start')}: {String(original.start).replace('T',' ')}<br/>{t('end')}: {String(original.end).replace('T',' ')}<br/>{t('people')}: {String(original.people)}<br/>{t('overnight')}: {t(original.overnight==='yes'?'yes':'no')}</p><RentalOptionsSummary locale={locale} lodging={original.lodging as RentalLodging|null} services={original.serviceChoices as RentalServiceChoices|null}/><h3>{r('meals')}</h3><ul>{(original.meals as RentalMeal[]).map((m,i)=><li key={i}>{m.day} · {r(m.meal)} · {m.portions} · {m.notes}<MealNeedsSummary locale={locale} needs={m.needs} portions={m.portions}/></li>)}</ul>{Boolean(original.notes)&&<p className="rental-prewrap">{String(original.notes)}</p>}</section>
  <section className="card"><h2>{r('state')}: {r(inquiry.state as RentalWord)}</h2>{q?<><h3>{t('quote')} · {r('version')} {q.version}</h3><p>{q.name}<br/>{q.start.replace('T',' ')} – {q.end.replace('T',' ')}</p><p>{r('people')}: {q.people} × {r('days')}: {q.days} × {r('rate')}: {money(q.rate)}</p><p>{r('total')}: <strong>{money(q.total)}</strong></p><RentalOptionsSummary locale={locale} lodging={q.lodging} services={q.serviceChoices}/><PriceBreakdown locale={locale} pricing={q.pricing}/><h3>{r('rooms')}</h3><ul>{q.cabinGroups.map((c,i)=><li key={i}>{c.name}{c.group?' · '+rentalOptionsCopy[locale][c.group==='male'?'maleGroup':'femaleGroup']:''}</li>)}</ul><h3>{r('meals')}</h3><ul>{q.meals.map(m=><li key={m.day+m.meal}>{m.day} · {r(m.meal)} · {m.portions} × {money(m.unit_cents)}<MealNeedsSummary locale={locale} needs={m.needs} portions={m.portions}/></li>)}</ul><h3>{r('services')}</h3><p className="rental-prewrap">{q.services||'—'}</p><h3>{r('terms')}</h3><p className="rental-prewrap">{q.terms||'—'}</p>{q.paymentSchedule&&<PaymentSchedule locale={locale} schedule={q.paymentSchedule} progress={q.paymentAtQuote}/>}<p>{t('quoteHelp')}</p></>:<p>{inquiry.state==='cancelled'?r('cancelled'):t('awaitingQuote')}</p>}</section>
 </main></div>;
}
