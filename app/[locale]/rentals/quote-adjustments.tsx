'use client';
import {useEffect,useRef,useState} from 'react';
import {panamaDate} from '../../../lib/registration';
import type {RentalPricing} from '../../../lib/rental-pricing';
import type {RentalDayPass} from '../../../lib/rental-quote-adjustments';
import {rentalPricingCopy} from '../../../lib/rental-pricing-copy';
export function RentalQuoteAdjustments({locale,pricing,dayPasses=[]}:{locale:'en'|'es';pricing?:RentalPricing|null;dayPasses?:RentalDayPass[]}){
 const t=rentalPricingCopy[locale],container=useRef<HTMLDivElement>(null),[passes,setPasses]=useState(dayPasses),[discount,setDiscount]=useState(String((pricing?.discount_cents??0)/100)),[reason,setReason]=useState(pricing?.discount_reason??'');
 useEffect(()=>{container.current?.closest('form')?.dispatchEvent(new Event('rental-quote-change'));},[JSON.stringify(passes),discount,reason]);
 return <div ref={container}><fieldset data-rental-field="discount"><legend>{t.discount}</legend><div className="grid"><label>{t.discountLabel}<input name="discount" type="number" min={0} step="0.01" max={999999999.99} value={discount} onChange={e=>setDiscount(e.target.value)}/></label><label>{t.discountReason}<input name="discountReason" maxLength={500} required={Number(discount)>0} value={reason} onChange={e=>setReason(e.target.value)}/></label></div><p>{locale==='en'?'The discount explanation appears on the quote.':'El motivo del descuento aparece en la cotización.'}</p></fieldset>
  <fieldset data-rental-field="dayPasses"><legend>{t.dayPasses}</legend><p>{t.dayPassHelp}</p><input name="dayPasses" type="hidden" value={JSON.stringify(passes)}/>
   {passes.map((pass,index)=><div className="card" key={pass.id}><div className="grid"><label>{t.addedOn}<input data-rental-field={'dayPasses.'+index+'.addedOn'} type="date" required max={panamaDate()} value={pass.addedOn} onChange={e=>setPasses(rows=>rows.map(p=>p.id===pass.id?{...p,addedOn:e.target.value}:p))}/></label><label>{t.visitors}<input data-rental-field={'dayPasses.'+index+'.visitors'} type="number" min={1} max={10000} required value={pass.visitors||''} onChange={e=>setPasses(rows=>rows.map(p=>p.id===pass.id?{...p,visitors:Number(e.target.value)}:p))}/></label></div><p>{new Intl.NumberFormat(locale==='es'?'es-PA':'en-US',{style:'currency',currency:'USD'}).format(pass.visitors*20)}</p><button type="button" className="secondary" onClick={()=>setPasses(rows=>rows.filter(p=>p.id!==pass.id))}>{locale==='en'?'Remove day passes':'Eliminar pases de día'}</button></div>)}
   <button type="button" className="secondary" disabled={passes.length>=366} onClick={()=>setPasses(rows=>[...rows,{id:crypto.randomUUID(),addedOn:panamaDate(),visitors:1}])}>{t.addDayPass}</button>
  </fieldset></div>;
}
