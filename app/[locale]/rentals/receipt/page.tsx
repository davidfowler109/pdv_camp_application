import {rentalEmailSettings} from '../../../../lib/rental-email';
import {PriceBreakdown} from '../price-breakdown';
import {PaymentSchedule} from '../payment-schedule';
import {DocumentEmail} from '../document-email';
import {rentalReceiptEmail,type ReceiptFinancials} from '../../../../lib/rental-document-email';
import {rentalPaymentCopy} from '../../../../lib/rental-payment-copy';
import {RentalOptionsSummary} from '../rental-options-summary';
import {notFound,redirect} from 'next/navigation';
import {getDatabase} from '../../../../lib/database';
import {currentRole} from '../../../../lib/session';
import {isLocale} from '../../../../lib/copy';
import type {RentalSnapshot} from '../../../../lib/camp-rentals';
import {rentalText,type RentalWord} from '../../../../lib/camp-rental-copy';
import {ReviewFrame} from '../../intake/review-frame';
import {PrintButton} from '../../intake/print/print-button';
export default async function RentalReceipt({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{payment?:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();if(await currentRole()!=='leadership')redirect('/'+locale);
 const {payment}=await searchParams;if(!payment||!/^\d{1,18}$/.test(payment))notFound();const db=await getDatabase();
 const row=(await db.query<{id:string;rental_id:string;amount_cents:string;method:'cash'|'transfer'|'yappy'|'other';reference:string;paid_on:string;recorded_by:string;snapshot:ReceiptFinancials;voided_at:Date|null;void_reason:string|null;voided_by:string|null}>('SELECT *,paid_on::text FROM rental_payment WHERE id=$1',[payment])).rows[0];if(!row)notFound();
 const branding=await rentalEmailSettings(db);
 const t=(key:RentalWord)=>rentalText(locale,key),s=row.snapshot.agreement,money=(n:number|string)=>new Intl.NumberFormat(locale==='es'?'es-PA':'en-US',{style:'currency',currency:'USD'}).format(Number(n)/100);
 return <ReviewFrame locale={locale} section="rentals/receipt" title={t('receipt')} rentalPayment={payment} backLink={{href:'/'+locale+'/rentals?rental='+row.rental_id,label:t('back')}}><div className="no-print"><PrintButton label={t('print')}/></div><DocumentEmail key={String(row.id)+':'+Boolean(row.voided_at)} locale={locale} type="receipt" logoUrl={branding.logo_url} email={s.customer.email} drafts={{en:rentalReceiptEmail('en',row),es:rentalReceiptEmail('es',row)}}/><article className="rental-document">
  <h2>Palabra de Vida Panamá · {t('receipt')} R-{String(row.id).padStart(6,'0')}</h2>
  {row.voided_at&&<p className="notice"><strong>{t('voided')}</strong><br/>{row.void_reason} · {row.voided_by}</p>}
  <h3>{s.customer.name}</h3><p>{s.customer.address}<br/>{s.customer.contact} · {s.customer.phone} · {s.customer.email}</p><p>{s.name} · {t('version')} {row.snapshot.version}</p>
  <p>{t('start')}: {s.start.replace('T',' ')}<br/>{t('end')}: {s.end.replace('T',' ')}</p>
<PriceBreakdown locale={locale} pricing={s.pricing}/><RentalOptionsSummary locale={locale} lodging={s.lodging} services={s.serviceChoices} rooms={s.rooms}/>  <p>{t('paidOn')}: {row.paid_on}<br/>{t('method')}: {t(row.method)}<br/>{t('reference')}: {row.reference||'—'}<br/>{t('actor')}: {row.recorded_by}</p>
  <p><strong>{t('amount')}: {money(row.amount_cents)}</strong></p><p>{t('total')}: {money(s.total)}<br/>{t('balance')} ({row.paid_on}): {money(row.snapshot.balance)}</p><p>{rentalPaymentCopy[locale].paid}: {money(row.snapshot.paidToDate??s.total-row.snapshot.balance)}</p><PaymentSchedule locale={locale} schedule={row.snapshot.paymentSchedule??undefined} progress={row.snapshot.paymentProgress??undefined}/><p>{t('documentHelp')}</p>
 </article></ReviewFrame>;
}
