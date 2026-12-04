import {rentalPricingCopy,rentalPriceLineLabel} from './rental-pricing-copy.ts';
import type {RentalSnapshot} from './camp-rentals.ts';
import type {RentalPaymentSchedule,RentalPaymentProgress} from './rental-payment-schedule.ts';
import {rentalText} from './camp-rental-copy.ts';
import {rentalPaymentCopy} from './rental-payment-copy.ts';
import {rentalOptionsCopy} from './rental-options-copy.ts';
import {rentalServiceKeys} from './rental-options.ts';
export type DocumentDraft={subject:string;body:string};
export type ReceiptFinancials={agreement:RentalSnapshot;version:number;balance:number;paidToDate?:number;paymentSchedule?:RentalPaymentSchedule|null;paymentProgress?:RentalPaymentProgress|null};
export function paymentEmailLines(locale:'en'|'es',schedule?:RentalPaymentSchedule|null,progress?:RentalPaymentProgress|null){
 const t=rentalPaymentCopy[locale],money=(n:number)=>new Intl.NumberFormat(locale==='es'?'es-PA':'en-US',{style:'currency',currency:'USD'}).format(n/100);
 if(!schedule)return [t.missing];
 const lines=[t.schedule,...schedule.stages.map(s=>t[s.kind]+': '+money(s.amount)+' — '+(s.due?t.due+' '+s.due:t.confirmation)+(progress?' · '+t.remaining+': '+money(progress.stages.find(p=>p.kind===s.kind)?.remaining??0):''))];
 if(progress&&progress.retained>0)lines.push(rentalPricingCopy[locale].retained+': '+money(progress.retained));
 if(progress)lines.push(progress.next?t.next+': '+money(progress.next.remaining)+' — '+(progress.next.due?t.due+' '+progress.next.due:t.confirmation):t.full);
 return lines;
}
export function rentalQuoteEmail(locale:'en'|'es',s:RentalSnapshot,reference:string,version:number):DocumentDraft{
 const t=rentalPaymentCopy[locale],o=rentalOptionsCopy[locale],money=(n:number)=>new Intl.NumberFormat(locale==='es'?'es-PA':'en-US',{style:'currency',currency:'USD'}).format(n/100);
 const choices=s.serviceChoices?[...rentalServiceKeys.filter(k=>s.serviceChoices![k]).map(k=>o[k]),o.cleaningDishwashing]:[];
 const lines=[t.greeting+' '+s.customer.contact+',','',s.customer.name,s.name,t.reference+': '+reference+' · '+t.version+' '+version,t.arrival+': '+s.start.replace('T',' '),t.departure+': '+s.end.replace('T',' '),'',s.pricing?t.people+': '+s.people+' · '+(s.pricing.package==='overnight'?rentalPricingCopy[locale].nights+': '+s.pricing.nights:rentalPricingCopy[locale].dayVisit):t.people+': '+s.people+' × '+t.days+': '+s.days+' × '+t.rate+': '+money(s.rate)+' = '+money(s.people*s.days*s.rate),...s.meals.map(m=>m.day+' · '+({breakfast:locale==='es'?'Desayuno':'Breakfast',lunch:locale==='es'?'Almuerzo':'Lunch',dinner:locale==='es'?'Cena':'Dinner'}[m.meal])+': '+m.portions+' × '+money(m.unit_cents)+' = '+money(m.portions*m.unit_cents)),t.total+': '+money(s.total),'',...paymentEmailLines(locale,s.paymentSchedule,s.paymentAtQuote),'',t.quoteHelp];
 if(s.pricing){lines.push('',rentalPricingCopy[locale].title,...s.pricing.lines.map(l=>rentalPriceLineLabel(locale,s.pricing!,l)+': '+(l.kind==='cleaning'&&!l.included?'$150 + $50 × '+(s.pricing!.calendarDays-1):l.quantity+' × '+(l.included?rentalPricingCopy[locale].included:money(l.unit)))+' = '+money(l.total)),...(s.pricing.discount_cents?[rentalPricingCopy[locale].discountReason+': '+s.pricing.discount_reason]:[]),rentalPricingCopy[locale].refunds);}
 if(choices.length||s.services)lines.push('',t.services,...choices,s.services);
 if(s.terms)lines.push('',t.terms,s.terms);
 lines.push('',t.regards);return {subject:t.quote+' — '+s.name+' · '+t.version+' '+version,body:lines.join('\n')};
}
export function rentalReceiptEmail(locale:'en'|'es',r:{id:string;amount_cents:string;paid_on:string;method:string;reference:string;snapshot:ReceiptFinancials;voided_at:unknown}):DocumentDraft{
 const t=rentalPaymentCopy[locale],s=r.snapshot,money=(n:number)=>new Intl.NumberFormat(locale==='es'?'es-PA':'en-US',{style:'currency',currency:'USD'}).format(n/100),number='R-'+String(r.id).padStart(6,'0');
 const lines=[t.greeting+' '+s.agreement.customer.contact+',','',r.voided_at?t.voidEmail:t.thanks,s.agreement.customer.name,s.agreement.name,t.receipt+': '+number,t.payment+': '+money(Number(r.amount_cents)),t.date+': '+r.paid_on,rentalText(locale,'method')+': '+rentalText(locale,r.method as 'cash'|'transfer'|'yappy'|'other'),t.reference+': '+(r.reference||'—'),'',t.total+': '+money(s.agreement.total),t.paid+': '+money(s.paidToDate??s.agreement.total-s.balance),t.balance+': '+money(s.balance),'',...paymentEmailLines(locale,s.paymentSchedule,s.paymentProgress),'',t.regards];
 return {subject:(r.voided_at?t.void+' · ':'')+t.receipt+' '+number+' — '+s.agreement.name,body:lines.join('\n')};
}
