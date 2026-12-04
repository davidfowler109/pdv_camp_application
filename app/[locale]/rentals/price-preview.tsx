'use client';
import {useEffect,useRef,useState} from 'react';
import {pricingFromForm,type RentalPricing} from '../../../lib/rental-pricing';
import {rentalPricingCopy} from '../../../lib/rental-pricing-copy';
import {PriceBreakdown} from './price-breakdown';
export function RentalPricePreview({locale}:{locale:'en'|'es'}){
 const ref=useRef<HTMLDivElement>(null),[pricing,setPricing]=useState<RentalPricing|null>(null),t=rentalPricingCopy[locale];
 useEffect(()=>{const form=ref.current?.closest('form');let timer:ReturnType<typeof setTimeout>|undefined;
  const update=()=>{if(!form)return;try{setPricing(pricingFromForm(new FormData(form)));}catch{setPricing(null);}};
  const changed=()=>{clearTimeout(timer);timer=setTimeout(update,0);};update();form?.addEventListener('input',changed);form?.addEventListener('change',changed);form?.addEventListener('rental-quote-change',changed);
  return()=>{clearTimeout(timer);form?.removeEventListener('input',changed);form?.removeEventListener('change',changed);form?.removeEventListener('rental-quote-change',changed);};
 },[]);
 return <div ref={ref} className="card"><input type="hidden" name="pricingMode" value="package"/><p>{t.minimum}</p><p>{t.help}</p><p>{t.noMeal}</p>{pricing&&<><PriceBreakdown locale={locale} pricing={pricing}/><p><strong>{t.total}: {new Intl.NumberFormat(locale==='es'?'es-PA':'en-US',{style:'currency',currency:'USD'}).format(pricing.total/100)}</strong></p></>}</div>;
}
