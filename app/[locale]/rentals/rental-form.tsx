'use client';
import {startTransition,useActionState,useEffect,useRef,useState,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {AppForm} from '../app-form';
import {saveRental} from './actions';
import {rentalText,type RentalWord} from '../../../lib/camp-rental-copy';
import {rentalProblems,type RentalIssue} from '../../../lib/rental-validation';
export function QuoteDetailsLink({label}:{label:string}){
 return <a className="action-link" href="#rental-pricing" aria-controls="rental-pricing" onClick={event=>{
  const section=document.getElementById('rental-pricing');if(!section)return;
  event.preventDefault();section.querySelector<HTMLElement>('h2')?.focus({preventScroll:true});section.scrollIntoView({block:'start',behavior:'instant'});
 }}>{label}</a>;
}
export function RentalForm({locale,children,destination}:{locale:'en'|'es';children:ReactNode;destination?:string}){
 const [result,action,pending]=useActionState(saveRental,null),router=useRouter(),message=useRef<HTMLDivElement>(null),form=useRef<HTMLFormElement>(null),submitting=useRef(false);
 const [clientIssues,setClientIssues]=useState<RentalIssue[]>([]);
 const issues=clientIssues.length?clientIssues:result?.issues??(result?.status==='reason'?[{field:'reason',code:'requiredField' as const}]:[]);
 const control=(field:string)=>Array.from(form.current?.querySelectorAll<HTMLElement>('input,select,textarea,[data-rental-field]')??[]).find(el=>el.dataset.rentalField===field||el.getAttribute('name')===field)??(field.match(/^meals\.\d+\.needs/)?form.current?.querySelector<HTMLElement>('[data-shared-meal-needs] [data-rental-field]'):undefined);
 const focus=(field:string)=>{let el=control(field);if(el?.getAttribute('type')==='hidden'||el?.tagName==='FIELDSET')el=el.closest('fieldset')?.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea')??el;let ancestor=el?.parentElement;while(ancestor){if(ancestor instanceof HTMLDetailsElement)ancestor.open=true;ancestor=ancestor.parentElement;}el?.focus();};
 const label=(field:string)=>{const el=control(field),text=el?.closest('label')?.firstChild?.textContent?.trim();const parts=field.split('.');if(text)return (parts[0]==='meals'&&parts.length>1?rentalText(locale,'meals')+' '+(Number(parts[1])+1)+' · ':'')+text;const labels:Record<string,RentalWord>={rooms:'rooms',serviceChoices:'services',groups:'specialGroups',needs:'specialGroups',food:'foodAllergies',diet:'dietaryRequirements',people:'people',days:'days',rate:'rate',turnover:'turnover',discount:'discountLabel' as RentalWord,dayPasses:'dayPasses' as RentalWord,discountReason:'discountReason',customer:'customer',name:form.current?.querySelector<HTMLInputElement>('[name=operation]')?.value==='customer'?'organization':'name',actor:'actor',reason:'reason',day:'day',unit_cents:'mealRate',portions:'portions'};return (parts[0]==='meals'&&parts.length>1?rentalText(locale,'meals')+' '+(Number(parts[1])+1)+' · ':'')+rentalText(locale,labels[parts.at(-1)!]??parts.at(-1) as RentalWord);};
 useEffect(()=>{submitting.current=false;if(result?.status==='deleted'){router.replace('/'+locale+'/rentals?status=deleted');router.refresh();}else if(result?.status==='saved'){if(destination&&result.id)router.replace(destination+result.id);router.refresh();}else if(result)message.current?.focus();},[result,router,destination,locale]);
 useEffect(()=>{for(const el of form.current?.querySelectorAll('[aria-invalid=true]')??[])el.removeAttribute('aria-invalid');for(const issue of issues)control(issue.field)?.setAttribute('aria-invalid','true');if(issues.length)message.current?.focus();},[clientIssues,result]);
 const key=result?.status==='reason'?'reasonRequired':result?.status;
 return <AppForm ref={form} noValidate action={action} busy={pending} onSubmit={event=>{
  event.preventDefault();if(pending||submitting.current)return;
  const data=new FormData(event.currentTarget),problems=rentalProblems(data);
  for(const el of Array.from(event.currentTarget.elements))if((el instanceof HTMLInputElement||el instanceof HTMLSelectElement||el instanceof HTMLTextAreaElement)&&el.willValidate&&!el.validity.valid){const field=el.dataset.rentalField||el.name;if(field&&!problems.some(p=>p.field===field))problems.push({field,code:el.validity.valueMissing?'requiredField':'invalidField'});}
  setClientIssues(problems);if(problems.length)return;submitting.current=true;startTransition(()=>action(data));
 }}>{(result||issues.length>0)&&<div ref={message} tabIndex={-1} role={(result?.status==='saved'||result?.status==='deleted')&&!issues.length?'status':'alert'} className="notice rental-errors">
  {issues.length?rentalText(locale,'fixFields'):rentalText(locale,key as RentalWord)}{!issues.length&&result?.detail?' · '+result.detail:''}
  {issues.length>0&&<ul>{issues.map((issue,i)=><li key={issue.field+i}><button className="rental-error-link" type="button" onClick={()=>focus(issue.field)}>{label(issue.field)}</button>: {rentalText(locale,issue.code)}</li>)}</ul>}
 </div>}<input type="hidden" name="locale" value={locale}/>{children}</AppForm>;
}
export {RentalMeals} from './rental-meals';
