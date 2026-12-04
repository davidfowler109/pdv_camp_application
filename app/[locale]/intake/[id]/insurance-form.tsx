'use client';
import {useActionState,useEffect,useRef} from 'react';
import {AppForm} from '../../app-form';
import {CamperInsuranceFields} from '../../camper-insurance-fields';
import {camperInsuranceCopy} from '../../../../lib/camper-insurance-fields';
import type {CamperInsuranceRecord} from '../../../../lib/camper-insurance';
import {saveCamperInsurance} from './insurance-action';
import {useRouter} from 'next/navigation';
export function CamperInsuranceForm({locale,id,record}:{locale:'en'|'es';id:string;record?:CamperInsuranceRecord}){
 const [result,action,pending]=useActionState(saveCamperInsurance,null),router=useRouter(),message=useRef<HTMLParagraphElement>(null),t=camperInsuranceCopy[locale];
 useEffect(()=>{if(result?.status==='saved')router.refresh();else if(result)message.current?.focus();},[result,router]);
 return <AppForm action={action} busy={pending}><input name="id" type="hidden" value={id}/><input name="revision" type="hidden" value={record?.revision??0}/>
  {!record&&<p className="notice">{t.missing}</p>}
  {result&&<p ref={message} tabIndex={-1} role={result.status==='saved'?'status':'alert'} className="notice">{t[result.status]}</p>}
  <CamperInsuranceFields locale={locale} values={record}/><div className="grid"><label>{t.actor}<input name="actor" required maxLength={100}/></label><label>{t.reason}<input name="reason" required maxLength={500}/></label></div><button>{t.save}</button>
 </AppForm>;
}
