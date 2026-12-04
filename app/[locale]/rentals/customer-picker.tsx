'use client';
import {useState} from 'react';
import {rentalText} from '../../../lib/camp-rental-copy';
import {matchingRentalCustomers,type CustomerContact} from '../../../lib/rental-customer-matching';

export function RentalCustomerPicker({locale,customers,current}:{locale:'en'|'es';customers:CustomerContact[];current?:CustomerContact&{in_directory?:boolean}}){
 const t=(key:Parameters<typeof rentalText>[1])=>rentalText(locale,key);
 const [selected,setSelected]=useState(current?.id??(customers.length?'':'new'));
 const [details,setDetails]=useState({customerName:'',customerAddress:'',customerContact:'',customerPhone:'',customerEmail:''});
 const isNew=selected==='new',pending=current?.in_directory===false&&selected===current.id;
 const matches=isNew?matchingRentalCustomers(customers,details.customerName,details.customerEmail):pending?matchingRentalCustomers(customers,current.name,current.email,current.id):[];
 return <fieldset className="rental-customer-picker"><legend>{t('customer')}</legend>
  <label>{t('customer')}<select name="customer" required value={selected} onChange={event=>setSelected(event.target.value)}>
   <option value="">—</option><option value="new">{t('newCustomer')}</option>
   {current?.in_directory===false&&<option value={current.id}>{t('inquiryContact')} · {current.name}</option>}
   {customers.map(c=><option key={c.id} value={c.id}>{c.name} · {c.contact}</option>)}
  </select></label>
  {isNew&&<><p>{t('newCustomerHelp')}</p><div className="grid">{(['customerName','customerAddress','customerContact','customerPhone','customerEmail'] as const).map(key=><label key={key}>{t(key)}<input name={key} required type={key==='customerEmail'?'email':'text'} maxLength={key==='customerName'?160:500} value={details[key]} onChange={event=>setDetails({...details,[key]:event.target.value})}/></label>)}</div></>}
  {pending&&<><p>{t('inquiryCustomerHelp')}</p><p>{current.name} · {current.contact} · {current.email}</p></>}
  {matches.length>0&&<div className="notice"><strong>{t('possibleCustomers')}</strong><ul>{matches.map(c=><li key={c.id}>{c.name} · {c.contact} · {c.email}{' '}<button type="button" onClick={()=>setSelected(c.id)}>{t('useCustomer')}</button></li>)}</ul>
   {isNew&&<label className="check"><input key={details.customerName+':'+details.customerEmail} name="distinctCustomer" type="checkbox" value="yes"/>{t('distinctCustomer')}</label>}
  </div>}
 </fieldset>;
}
