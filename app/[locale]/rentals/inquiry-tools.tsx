'use client';
import {rentalPricingCopy} from '../../../lib/rental-pricing-copy';
import {RentalOptions} from './rental-options';
import {useActionState,useEffect,useRef,useState,startTransition} from 'react';
import {useRouter} from 'next/navigation';
import Link from '../app-link';
import {AppForm} from '../app-form';
import {DateRangeFields} from '../date-range-fields';

import {sendRentalInquiry,publishRentalQuote} from './inquiry-actions';
import {inquiryText,type InquiryWord} from '../../../lib/rental-inquiry-copy';
import {rentalText,type RentalWord} from '../../../lib/camp-rental-copy';
import {inquiryProblems} from '../../../lib/rental-inquiry-validation';
import type {RentalIssue} from '../../../lib/rental-validation';

export function InquiryLink({locale,path,privateLink=false}:{locale:'en'|'es';path:string;privateLink?:boolean}){
 const [origin,setOrigin]=useState(''),[feedback,setFeedback]=useState<'copied'|'copyFailed'|null>(null),t=(key:InquiryWord)=>inquiryText(locale,key);
 useEffect(()=>setOrigin(window.location.origin),[]);const relative='/'+locale+path,url=origin+relative;
 return <div><label>{t(privateLink?'privateLink':'publicLink')}<input readOnly value={url} onFocus={e=>e.currentTarget.select()}/></label><button className="secondary" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(url);setFeedback('copied');}catch{setFeedback('copyFailed');}}}>{t('copy')}</button>{' '}<Link href={relative}>{t('open')}</Link>{feedback&&<p role={feedback==='copyFailed'?'alert':'status'}>{t(feedback)}</p>}{origin&&/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(origin)&&<p className="muted">{t('localLink')}</p>}</div>;
}
export function InquiryForm({locale,ticket}:{locale:'en'|'es';ticket:{nonce:string;expires:string;signature:string}}){
 const [result,action,pending]=useActionState(sendRentalInquiry,null),[problems,setProblems]=useState<RentalIssue[]>([]),router=useRouter(),panel=useRef<HTMLDivElement>(null),form=useRef<HTMLFormElement>(null),guard=useRef(false);
 const t=(key:InquiryWord)=>inquiryText(locale,key),issues=problems.length?problems:result?.issues??[];
 const find=(field:string)=>Array.from(form.current?.querySelectorAll<HTMLElement>('input,select,textarea,[data-rental-field]')??[]).find(el=>el.dataset.rentalField===field||el.getAttribute('name')===field)??(field.match(/^meals\.\d+\.needs/)?form.current?.querySelector<HTMLElement>('[data-shared-meal-needs] [data-rental-field]'):undefined);
 const focus=(field:string)=>{let el=find(field);if(el?.tagName==='FIELDSET')el=el.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea')??el;for(let parent=el?.parentElement;parent;parent=parent.parentElement)if(parent instanceof HTMLDetailsElement)parent.open=true;el?.focus();};
 const label=(field:string)=>{const el=find(field);return el?.closest('label')?.firstChild?.textContent?.trim()||(field.startsWith('meals')?rentalText(locale,'meals'):(['serviceChoices','rooms'].includes(field)?rentalText(locale,'services'):t(field as InquiryWord)));};
 useEffect(()=>{guard.current=false;if(result?.status==='saved'&&result.path)router.push('/'+locale+result.path);else if(result)panel.current?.focus();},[result,router,locale]);
 useEffect(()=>{for(const el of form.current?.querySelectorAll('[aria-invalid=true]')??[])el.removeAttribute('aria-invalid');for(const issue of issues)find(issue.field)?.setAttribute('aria-invalid','true');if(issues.length)panel.current?.focus();},[problems,result]);
 return <AppForm ref={form} noValidate action={action} busy={pending} onSubmit={e=>{
  e.preventDefault();if(pending||guard.current)return;const data=new FormData(e.currentTarget),errors=inquiryProblems(data);
  for(const el of Array.from(e.currentTarget.elements))if((el instanceof HTMLInputElement||el instanceof HTMLSelectElement||el instanceof HTMLTextAreaElement)&&el.willValidate&&!el.validity.valid){const field=el.dataset.rentalField||el.name;if(field&&!errors.some(i=>i.field===field))errors.push({field,code:el.validity.valueMissing?'requiredField':'invalidField'});}
  setProblems(errors);if(errors.length)return;guard.current=true;startTransition(()=>action(data));
 }}>
  {(issues.length>0||result&&result.status!=='saved')&&<div className="notice rental-errors" role="alert" tabIndex={-1} ref={panel}>{issues.length?rentalText(locale,'fixFields'):t(result?.limited?'limited':result?.status==='unavailable'?'failed':'expired')}{issues.length>0&&<ul>{issues.map((issue,i)=><li key={issue.field+i}><button type="button" className="rental-error-link" onClick={()=>focus(issue.field)}>{label(issue.field)}</button>: {rentalText(locale,issue.code)}</li>)}</ul>}</div>}
  {Object.entries(ticket).map(([name,value])=><input type="hidden" key={name} name={name} value={value}/>)}
  <div className="inquiry-trap" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
  <div className="grid">{(['organization','address','contact','phone','email','name'] as const).map(key=><label key={key}>{t(key)} *<input name={key} required maxLength={key==='address'?500:key==='email'?254:key==='phone'?80:160} type={key==='email'?'email':key==='phone'?'tel':'text'}/></label>)}
   <DateRangeFields type="datetime-local" startLabel={t('start')+' *'} endLabel={t('end')+' *'}/>
   <label>{t('people')} *<input name="people" type="number" min={1} max={10000} required/></label>

  </div><p>{rentalPricingCopy[locale].minimum}</p><RentalOptions locale={locale}/>
  <label>{t('notes')}<textarea name="notes" maxLength={2000}/></label><label className="check"><input type="checkbox" name="consent" value="yes" required/>{t('consent')} *</label><p>{t('requestOnly')}</p><button>{t('send')}</button>
 </AppForm>;
}
export function QuoteSharing({locale,id,revision}:{locale:'en'|'es';id:string;revision:number}){
 const [result,action,pending]=useActionState(publishRentalQuote,null),t=(key:InquiryWord)=>inquiryText(locale,key),message=useRef<HTMLParagraphElement>(null);
 useEffect(()=>{if(result&&result.status!=='saved')message.current?.focus();},[result]);
 return <div><p>{t('shareHelp')}</p><AppForm action={action} busy={pending}><input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={revision}/><label>{t('staffName')}<input name="actor" required maxLength={160}/></label><button>{t('shareQuote')}</button>{result&&result.status!=='saved'&&<p className="notice" role="alert" ref={message} tabIndex={-1}>{rentalText(locale,result.status==='reason'?'reasonRequired':result.status as RentalWord)}</p>}</AppForm>{result?.path&&<InquiryLink locale={locale} path={result.path} privateLink/>}</div>;
}
