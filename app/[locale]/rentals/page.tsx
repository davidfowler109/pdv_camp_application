import {RentalQuoteAdjustments} from './quote-adjustments';
import {RentalCustomerPicker} from './customer-picker';
import {matchingRentalCustomers} from '../../../lib/rental-customer-matching';
import {RentalPricePreview} from './price-preview';
import {PriceBreakdown} from './price-breakdown';
import {rentalPricingCopy} from '../../../lib/rental-pricing-copy';
import {rentalPaymentCopy} from '../../../lib/rental-payment-copy';
import {PaymentSchedule} from './payment-schedule';
import {RentalEmailComposer} from './email-composer';
import {rentalEmailSettings} from '../../../lib/rental-email';
import {RentalOptions} from './rental-options';
import {RentalOptionsSummary} from './rental-options-summary';
import {randomUUID} from 'node:crypto';
import {notFound,redirect} from 'next/navigation';
import Link from '../app-link';
import {getDatabase} from '../../../lib/database';
import {currentRole} from '../../../lib/session';
import {isLocale} from '../../../lib/copy';
import {panamaDate} from '../../../lib/registration';
import {rentalBookings,rentalCustomers,type RentalCustomer,type RentalMeal,type RentalSnapshot} from '../../../lib/camp-rentals';
import {rentalText,type RentalWord} from '../../../lib/camp-rental-copy';
import {ReviewFrame} from '../intake/review-frame';
import {RentalForm,RentalMeals,QuoteDetailsLink} from './rental-form';
import {DateRangeFields} from '../date-range-fields';
import {InquiryLink,QuoteSharing} from './inquiry-tools';
import {inquiryText,type InquiryWord} from '../../../lib/rental-inquiry-copy';
import {FacilityDateSummary} from '../facility-date-summary';
import {MealNeedsSummary} from './meal-needs-summary';
import {canDeleteRental,canDeleteRentalCustomer} from '../../../lib/rental-deletion';

export default async function Rentals({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{rental?:string;customer?:string;status?:string}>}){
 const {locale}=await params;if(!isLocale(locale))notFound();if(await currentRole()!=='leadership')redirect('/'+locale);
 const query=await searchParams,db=await getDatabase(),t=(key:RentalWord)=>rentalText(locale,key),base='/'+locale+'/rentals';
 const [customers,bookings,rooms]=await Promise.all([rentalCustomers(db),rentalBookings(db),db.query<{id:number;name:string;beds:number;active:boolean}>(`SELECT d.id,b.name||' · '||d.name AS name,COALESCE(d.default_usable_beds,d.physical_beds) AS beds,d.active FROM dorm d JOIN building b ON b.id=d.building_id WHERE d.room_kind='camper' ORDER BY b.name,d.name,d.id`).then(r=>r.rows)]);
 const emailSettings=await rentalEmailSettings(db);
 const selected=bookings.find(b=>b.id===query.rental),creating=query.rental==='new',customer=customers.find(c=>c.id===query.customer);
 const bookingCustomer=selected?(customers.find(c=>c.id===selected.customer_id)??(await db.query<RentalCustomer>('SELECT * FROM rental_customer WHERE id=$1',[selected.customer_id])).rows[0]):customer;
 const editable=creating||selected&&!['completed','cancelled'].includes(selected.state),id=selected?.id??randomUUID();
 const money=(cents:number|string)=>new Intl.NumberFormat(locale==='es'?'es-PA':'en-US',{style:'currency',currency:'USD'}).format(Number(cents)/100);
 const [agreements,payments,meals,history]=selected?await Promise.all([
  db.query<{revision:number;snapshot:RentalSnapshot;accepted_by:string|null;accepted_on:string|null}>('SELECT revision,snapshot,accepted_by,accepted_on::text FROM rental_agreement WHERE rental_id=$1 ORDER BY revision DESC',[selected.id]).then(r=>r.rows),
  db.query<{id:string;amount_cents:string;method:'cash'|'transfer'|'yappy'|'other';paid_on:string;reference:string;voided_at:Date|null}>('SELECT id,amount_cents,method,paid_on::text,reference,voided_at FROM rental_payment WHERE rental_id=$1 ORDER BY id',[selected.id]).then(r=>r.rows),
  db.query<RentalMeal>('SELECT day::text,meal,portions,unit_cents,notes,needs,charge_kind FROM rental_meal WHERE rental_id=$1 ORDER BY day,meal',[selected.id]).then(r=>r.rows),
  db.query<{operation:string;recorded_by:string;reason:string;recorded_at:Date}>('SELECT operation,recorded_by,reason,recorded_at FROM rental_history WHERE rental_id=$1 ORDER BY id DESC',[selected.id]).then(r=>r.rows),
 ]):[[],[],[],[]];
 const current=agreements.find(a=>a.revision===selected?.agreement_revision),paid=payments.filter(p=>!p.voided_at).reduce((n,p)=>n+Number(p.amount_cents),0);
 const inquiry=selected?(await db.query<{original_request:Record<string,unknown>;published_revision:number|null;created_customer_id:string|null}>('SELECT original_request,published_revision,created_customer_id FROM rental_inquiry WHERE rental_id=$1',[selected.id])).rows[0]:undefined;
 const it=(key:InquiryWord)=>inquiryText(locale,key),unpriced=selected?.price_ready===false;
 const matches=inquiry&&bookingCustomer?.in_directory===false?matchingRentalCustomers(customers,bookingCustomer.name,bookingCustomer.email,bookingCustomer.id):[];
 const [deletableRental,deletableCustomer]=await Promise.all([selected?canDeleteRental(db,selected.id):false,customer?canDeleteRentalCustomer(db,customer.id):false]);
 const hidden=(operation:string)=><><input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={selected?.revision??0}/><input type="hidden" name="operation" value={operation}/></>;
 const actor=<label>{t('actor')}<input name="actor" required maxLength={160}/></label>;
 const reason=<label>{t('reason')}<input name="reason" required maxLength={1000}/></label>;
 return <ReviewFrame locale={locale} section="rentals" title={t('title')} rental={selected?.id}>
  {query.status==='deleted'&&<p className="notice" role="status">{t('deleted')}</p>}
  <p>{t('help')}</p><p><Link className="action-link" href={base+'?rental=new'}>{t('newBooking')}</Link>{' '}<Link href={base+'/meals'}>{t('kitchen')}</Link>{' '}<Link href={'/'+locale+'/facilities'}>{locale==='es'?'Calendario':'Facilities calendar'}</Link></p>
  <RentalEmailComposer key={customer?.id??selected?.customer_id??'new'} locale={locale} settings={emailSettings} customers={customers.map(c=>({id:c.id,name:c.name,contact:c.contact,email:c.email}))} initialCustomer={customer?.id??selected?.customer_id}/>
  <details className="card"><summary>{it('publicLink')}</summary><p>{it('requestOnly')}</p><InquiryLink locale={locale} path="/rentals/inquire"/></details>
  {inquiry&&<section className="card"><h2>{it('submitted')}</h2><p>{it('reviewQuote')}</p><details><summary>{it('requested')}</summary><dl>{Object.entries(inquiry.original_request).filter(([key])=>!['consent','notice','meals','lodging','serviceChoices'].includes(key)).map(([key,value])=><div key={key}><dt>{it(key as InquiryWord)}</dt><dd className="rental-prewrap">{key==='overnight'?it(value==='yes'?'yes':'no'):String(value)}</dd></div>)}</dl><RentalOptionsSummary locale={locale} lodging={inquiry.original_request.lodging as import('../../../lib/rental-options').RentalLodging|null} services={inquiry.original_request.serviceChoices as import('../../../lib/rental-options').RentalServiceChoices|null}/><h3>{t('meals')}</h3><ul>{(inquiry.original_request.meals as RentalMeal[]).map((m,i)=><li key={i}>{m.day} · {t(m.meal)} · {m.portions} · {m.notes}<MealNeedsSummary locale={locale} needs={m.needs} portions={m.portions}/></li>)}</ul></details>{matches.length>0&&<div className="notice"><strong>{it('matching')}</strong><p>{it('matchHelp')}</p><ul>{matches.map(c=><li key={c.id}>{c.name} · {c.contact} · {c.email}</li>)}</ul></div>}</section>}
  <section className="card"><h2>{t('bookings')}</h2>{bookings.length?<div className="roster-scroll"><table className="roster-table"><thead><tr><th>{t('name')}</th><th>{t('customer')}</th><th>{t('start')}</th><th>{t('state')}</th><th>{t('total')}</th></tr></thead><tbody>{bookings.map(b=><tr key={b.id}><th><Link href={base+'?rental='+b.id}>{b.name}</Link></th><td>{b.customer_name}</td><td>{b.start.replace('T',' ')}</td><td>{t(b.state)}</td><td>{b.price_ready===false?it('awaitingQuote'):money(b.total_cents)}</td></tr>)}</tbody></table></div>:<p>{t('none')}</p>}</section>
  <details className="card" open={Boolean(query.customer)||!customers.length}><summary>{t('customers')}</summary><p>{t('customerHelp')}</p><p><Link href={base+'?customer=new'}>{t('newCustomer')}</Link></p><ul>{customers.map(c=><li key={c.id}><Link href={base+'?customer='+c.id}>{c.name}</Link> · {c.contact}</li>)}</ul>
   {(customer||query.customer==='new'||!customers.length)&&<RentalForm locale={locale} key={customer?.id+':'+customer?.revision} destination={base+'?customer='}><input type="hidden" name="operation" value="customer"/><input type="hidden" name="id" value={customer?.id??randomUUID()}/><input type="hidden" name="revision" value={customer?.revision??0}/><div className="grid">
    {(['name','address','contact','phone','email'] as const).map(k=><label key={k}>{t(k==='name'?'organization':k)}<input name={k} required maxLength={k==='name'?160:500} type={k==='email'?'email':'text'} defaultValue={customer?.[k]}/></label>)}{actor}{customer&&reason}</div><button>{t('saveCustomer')}</button></RentalForm>}
   {customer&&<details><summary>{t('deleteCustomer')}</summary>{deletableCustomer?<RentalForm locale={locale} key={'deleteCustomer'+customer.id+':'+customer.revision}><input type="hidden" name="operation" value="deleteCustomer"/><input type="hidden" name="id" value={customer.id}/><input type="hidden" name="revision" value={customer.revision}/><p><strong>{customer.name}</strong></p><div className="grid">{actor}{reason}</div><label className="check"><input name="confirmDelete" type="checkbox" value="yes" required/>{t('confirmDelete')}</label><button>{t('deleteCustomer')}</button></RentalForm>:<p>{t('protected')}</p>}</details>}
  </details>
  {editable&&<section className="card" id="rental-pricing"><h2 tabIndex={-1}>{unpriced?t('prepareQuote')+' · '+selected?.name:selected?.name??t('newBooking')}</h2><p>{rentalPricingCopy[locale].legacy}</p><RentalForm locale={locale} key={id+':'+(selected?.revision??0)} destination={creating?base+'?rental=':undefined}>{hidden('save')}<RentalCustomerPicker locale={locale} customers={customers} current={bookingCustomer}/><div className="grid">
   <label>{t('name')}<input name="name" required maxLength={160} defaultValue={selected?.name}/></label>
   <DateRangeFields type="datetime-local" startLabel={t('start')} endLabel={t('end')} start={selected?.start} end={selected?.end}/>
   <label>{t('turnover')}<input name="turnover" type="number" min={0} max={10080} required defaultValue={selected?.turnover_minutes??0}/></label>
   <label>{t('people')}<input name="people" type="number" min={1} max={10000} required defaultValue={selected?.reserved_count}/></label></div>
   <FacilityDateSummary locale={locale} id={id} kind="rental"/>
   <label>{t('services')}<textarea name="services" maxLength={4000} defaultValue={selected?.services}/></label><label>{t('terms')}<textarea name="terms" maxLength={8000} defaultValue={selected?.terms}/></label>
   <RentalOptions locale={locale} lodging={selected?.lodging} services={selected?.service_choices} rooms={rooms} selected={selected?.rooms} priceOptions={selected?.pricing?.options}/>
   <RentalMeals locale={locale} initial={meals} people={selected?.reserved_count??50}/><RentalQuoteAdjustments locale={locale} pricing={selected?.pricing} dayPasses={selected?.day_passes}/><RentalPricePreview locale={locale}/><div className="grid">{actor}{selected&&reason}</div>
   {selected?.state==='confirmed'&&<label className="check"><input name="amend" type="checkbox" value="yes" required/>{t('amend')}</label>}<p>{rentalPricingCopy[locale].amendHelp}</p><button>{selected?rentalPricingCopy[locale].saveQuote:t('save')}</button></RentalForm></section>}
  {selected&&<>
   <section className="card"><h2>{selected.name} · {t(selected.state)}</h2><p>{t('total')}: <strong>{unpriced?it('awaitingQuote'):money(selected.total_cents)}</strong> · {t('paid')}: {money(paid)} · {t('balance')}: <strong>{unpriced?it('awaitingQuote'):money(Math.max(0,Number(selected.total_cents)-paid))}</strong></p><p>{t('people')}: {selected.reserved_count} · {selected.pricing?rentalPricingCopy[locale].nights:t('days')}: {selected.billable_days} · {t('actual')}: {selected.actual_count??'—'}</p>
    {!unpriced&&paid>Number(selected.total_cents)&&<p className="notice">{rentalPricingCopy[locale].retained}: {money(paid-Number(selected.total_cents))}</p>}
    {!unpriced&&<PriceBreakdown locale={locale} pricing={current?.snapshot.pricing}/>}
    {!unpriced&&current&&!current.snapshot.paymentSchedule&&<p className="notice">{rentalPaymentCopy[locale].legacyQuote}</p>}
    {!unpriced&&current?.snapshot.paymentSchedule&&<PaymentSchedule locale={locale} schedule={current.snapshot.paymentSchedule} paid={paid} today={panamaDate()}/>}
    <RentalOptionsSummary locale={locale} lodging={selected.lodging} services={selected.service_choices} rooms={rooms.filter(r=>selected.rooms.includes(r.id))}/>
    {unpriced?<div className="notice"><p>{t('prepareQuoteHelp')}</p><QuoteDetailsLink label={t('goToQuoteDetails')}/></div>:<><p>{current?.accepted_by?t('accepted')+' · '+current.accepted_by+' · '+current.accepted_on:t('pendingAcceptance')}</p>{selected.state==='inquiry'?<p className="notice">{t('nextQuoted')}</p>:selected.state==='quoted'&&<p className="notice">{t(current?.accepted_by?'nextConfirm':'nextAcceptance')}</p>}</>}
    {!unpriced&&<p><Link className="action-link" href={base+'/quote?rental='+id+'&version='+selected.agreement_revision}>{locale==='en'?'View / print quote and prepare email':'Ver / imprimir cotización y preparar correo'}</Link></p>}
    {inquiry&&selected.price_ready&&['quoted','confirmed','completed'].includes(selected.state)&&<QuoteSharing locale={locale} id={selected.id} revision={selected.revision}/>}<h3>{t('agreement')}</h3><p>{t('snapshot')}</p><ul>{agreements.map(a=><li key={a.revision}><Link href={base+'/agreement?rental='+id+'&version='+a.revision}>{t('version')} {a.revision}</Link>{a.accepted_by?' · '+t('accepted')+' · '+a.accepted_by:''}</li>)}</ul>
    {history.some(h=>h.operation==='markShared'||h.operation==='publishQuote')?<p>{t('quoteShared')}</p>:selected.price_ready&&['quoted','confirmed'].includes(selected.state)&&<details><summary>{t('markShared')}</summary><p>{t('sharedHelp')}</p><RentalForm locale={locale} key={'markShared'+selected.revision}>{hidden('markShared')}<div className="grid">{actor}{reason}</div><label className="check"><input name="confirmChange" type="checkbox" value="yes" required/>{t('confirmChange')}</label><button>{t('markShared')}</button></RentalForm></details>}
    {!unpriced&&!current?.accepted_by&&!['completed','cancelled'].includes(selected.state)&&<RentalForm locale={locale} key={'accept'+selected.revision}>{hidden('accept')}<div className="grid"><label>{t('signer')}<input name="signer" required maxLength={160}/></label><label>{t('acceptedOn')}<input type="date" name="acceptedOn" required max={panamaDate()}/></label>{actor}</div><label className="check"><input type="checkbox" name="verified" value="yes" required/>{t('verified')}</label><button>{t('accept')}</button></RentalForm>}
    {!unpriced&&['quoted','confirmed'].includes(selected.state)&&paid<Math.min(15000,Number(selected.total_cents))&&<p className="notice">{t('depositRequired')}</p>}
    {!unpriced&&!['completed','cancelled'].includes(selected.state)&&<RentalForm locale={locale} key={'state'+selected.revision}>{hidden('state')}<input type="hidden" name="state" value={selected.state==='inquiry'?'quoted':selected.state==='quoted'?'confirmed':'completed'}/>{selected.state==='quoted'&&bookingCustomer?.in_directory===false&&matches.length>0&&<div className="notice"><p>{t('customerMatch')}</p><p><a href="#rental-pricing">{t('goToQuoteDetails')}</a></p><label className="check"><input name="distinctCustomer" type="checkbox" value="yes"/>{t('distinctCustomer')}</label></div>}<div className="grid">{actor}{reason}</div><label className="check"><input type="checkbox" name="confirmChange" value="yes" required/>{t('confirmChange')}</label><button disabled={selected.state==='quoted'&&(!current?.accepted_by||paid<Math.min(15000,Number(selected.total_cents)))}>{t(selected.state==='inquiry'?'quote':selected.state==='quoted'?'confirm':'complete')}</button></RentalForm>}
    {!['completed','cancelled'].includes(selected.state)&&<details><summary>{t('cancel')}</summary><p>{t('cancelHelp')}</p><RentalForm locale={locale} key={'cancel'+selected.revision}>{hidden('state')}<input type="hidden" name="state" value="cancelled"/><div className="grid">{actor}{reason}</div><label className="check"><input type="checkbox" name="confirmChange" value="yes" required/>{t('confirmChange')}</label><button>{t('cancel')}</button></RentalForm></details>}
    {['confirmed','completed'].includes(selected.state)&&<details><summary>{t('actual')}</summary><RentalForm locale={locale} key={'attendance'+selected.revision}>{hidden('attendance')}<div className="grid"><label>{t('actual')}<input name="actual" type="number" required min={0} max={10000} defaultValue={selected.actual_count??undefined}/></label>{actor}{reason}</div><button>{t('recordAttendance')}</button></RentalForm></details>}
   </section>
   <section className="card"><h2>{t('payment')}</h2><p>{t('documentHelp')}</p>{selected.state!=='cancelled'&&Number(selected.total_cents)>paid&&<RentalForm locale={locale} key={'payment'+selected.revision}>{hidden('payment')}<input type="hidden" name="request" value={randomUUID()}/><div className="grid"><label>{t('amount')}<input name="amount" type="number" min="0.01" step="0.01" required/></label><label>{t('method')}<select name="method">{(['cash','transfer','yappy','other'] as const).map(m=><option key={m} value={m}>{t(m)}</option>)}</select></label><label>{t('reference')}<input name="reference" maxLength={160}/></label><label>{t('paidOn')}<input name="paidOn" type="date" required max={panamaDate()}/></label>{actor}</div><button>{t('payment')}</button></RentalForm>}
    <ul>{payments.map(p=><li key={p.id}><Link href={base+'/receipt?payment='+p.id}>{t('receipt')} R-{String(p.id).padStart(6,'0')}</Link> · {p.paid_on} · {t(p.method)} · {money(p.amount_cents)}{p.voided_at?<strong> · {t('voided')}</strong>:<details><summary>{t('void')}</summary><RentalForm locale={locale} key={'void'+p.id+':'+selected.revision}>{hidden('void')}<input type="hidden" name="payment" value={p.id}/><div className="grid">{actor}{reason}</div><label className="check"><input type="checkbox" name="confirmChange" required value="yes"/>{t('confirmChange')}</label><button>{t('void')}</button></RentalForm></details>}</li>)}</ul>
   </section>
   <details className="card"><summary>{t('history')}</summary><ul>{history.map((h,i)=><li key={i}>{new Date(h.recorded_at).toLocaleString(locale,{timeZone:'America/Panama'})} · {h.recorded_by} · {t(({save:'save',state:'state',accept:'accept',payment:'payment',void:'void',attendance:'recordAttendance'} as Record<string,RentalWord>)[h.operation]??'save')}{h.reason?' · '+h.reason:''}</li>)}</ul></details>
   <details className="card"><summary>{t('deleteRental')}</summary>{deletableRental?<RentalForm locale={locale} key={'deleteRental'+selected.revision}>{hidden('deleteRental')}<p>{t('deleteHelp')}</p><p><strong>{selected.name}</strong></p><div className="grid">{actor}{reason}</div><label className="check"><input name="confirmDelete" type="checkbox" value="yes" required/>{t('confirmDelete')}</label><button>{t('deleteRental')}</button></RentalForm>:<p>{t('protected')}</p>}</details>
  </>}
 </ReviewFrame>;
}
