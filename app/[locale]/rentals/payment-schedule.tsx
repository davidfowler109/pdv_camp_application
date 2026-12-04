import {rentalPricingCopy} from '../../../lib/rental-pricing-copy';
import {rentalPaymentProgress,type RentalPaymentSchedule,type RentalPaymentProgress} from '../../../lib/rental-payment-schedule';
import {rentalPaymentCopy} from '../../../lib/rental-payment-copy';
export function PaymentSchedule({locale,schedule,paid,progress,today}:{locale:'en'|'es';schedule?:RentalPaymentSchedule;paid?:number;progress?:RentalPaymentProgress;today?:string}){
 const t=rentalPaymentCopy[locale],money=(c:number)=>new Intl.NumberFormat(locale==='es'?'es-PA':'en-US',{style:'currency',currency:'USD'}).format(c/100);
 const p=progress??(schedule&&paid!==undefined?rentalPaymentProgress(schedule,paid):undefined);
 if(!schedule)return <p>{t.missing}</p>;
 return <section><h3>{t.schedule}</h3><p>{t.help}</p><div className="roster-scroll"><table className="roster-table"><thead><tr><th>{t.schedule}</th><th>{t.due}</th><th>{t.amount}</th>{p&&<th>{t.remaining}</th>}</tr></thead><tbody>{schedule.stages.map(s=>{const remaining=p?.stages.find(x=>x.kind===s.kind)?.remaining;return <tr key={s.kind}><td>{t[s.kind]}</td><td>{s.due??t.confirmation}{today&&s.due&&s.due<=today&&(remaining??s.amount)>0?' · '+t.dueNow:''}</td><td>{money(s.amount)}</td>{p&&<td>{money(remaining??0)}</td>}</tr>;})}</tbody></table></div>
  {p&&p.retained>0&&<p className="notice">{rentalPricingCopy[locale].retained}: <strong>{money(p.retained)}</strong></p>}
  {p&&<><p>{t.paid}: <strong>{money(p.paid)}</strong> · {t.balance}: <strong>{money(p.balance)}</strong></p>{p.next?<p>{t.next}: <strong>{money(p.next.remaining)}</strong> · {t.due}: <strong>{p.next.due??t.confirmation}</strong></p>:<p><strong>{t.full}</strong></p>}</>}
 </section>;
}
