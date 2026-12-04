'use client';
import {useRef,useState} from 'react';
import type {DocumentDraft} from '../../../lib/rental-document-email';
import {rentalEmailCopy} from '../../../lib/rental-email-copy';
import {rentalPaymentCopy} from '../../../lib/rental-payment-copy';
import {rentalEmailHtml} from '../../../lib/rental-email-html';
export function DocumentEmail({locale,type,email,drafts,logoUrl}:{locale:'en'|'es';type:'quote'|'receipt';email:string;drafts:Record<'en'|'es',DocumentDraft>;logoUrl?:string}){
 const t=rentalEmailCopy[locale],p=rentalPaymentCopy[locale],[language,setLanguage]=useState<'en'|'es'>(locale),[edits,setEdits]=useState(drafts),[mode,setMode]=useState<'text'|'html'>('html'),[recipient,setRecipient]=useState(email),[feedback,setFeedback]=useState('');
 const bodyControl=useRef<HTMLTextAreaElement>(null),htmlControl=useRef<HTMLDivElement>(null),draft=edits[language],html=rentalEmailHtml(draft.body,null,{locale:language,type,logoUrl});
 const change=(field:'subject'|'body',value:string)=>{setEdits(old=>({...old,[language]:{...old[language],[field]:value}}));setFeedback('');};
 async function copy(body:boolean){
  if(body&&mode==='html')try{await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob([draft.body],{type:'text/plain'})})]);setFeedback(t.copied);return;}catch{
   try{await navigator.clipboard.writeText(draft.body);setFeedback(t.plainCopy);return;}catch{if(htmlControl.current){const range=document.createRange();range.selectNodeContents(htmlControl.current);const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range);}setFeedback(t.manualHtml);return;}
  }
  try{await navigator.clipboard.writeText(body?draft.body:draft.subject);setFeedback(t.copied);}catch{setFeedback(t.failed);if(body){bodyControl.current?.focus();bodyControl.current?.select();}}
 }
 return <details className="card no-print"><summary>{type==='quote'?p.quoteEmail:p.receiptEmail}</summary><p>{locale==='en'?'Copy this email into your reply. Editing it does not change the saved document or send a message.':'Copie este correo en su respuesta. Editarlo no modifica el documento guardado ni envía un mensaje.'}</p>
  <div className="grid"><label>{t.email}<input type="email" value={recipient} onChange={e=>setRecipient(e.target.value)}/></label><label>{t.language}<select value={language} onChange={e=>{setLanguage(e.target.value as 'en'|'es');setFeedback('');}}><option value="es">Español</option><option value="en">English</option></select></label></div>
  <label>{t.subject}<input value={draft.subject} onChange={e=>change('subject',e.target.value)}/></label><label>{t.format}<select value={mode} onChange={e=>{setMode(e.target.value as 'text'|'html');setFeedback('');}}><option value="text">{t.textMode}</option><option value="html">{t.htmlMode}</option></select></label>
  {mode==='text'?<label>{t.body}<textarea ref={bodyControl} rows={22} value={draft.body} onChange={e=>change('body',e.target.value)}/></label>:<div className="card" ref={htmlControl} role="region" aria-label={t.htmlMode} dangerouslySetInnerHTML={{__html:html}}/>}
  <button type="button" onClick={()=>copy(true)}>{t.copy}</button>{' '}<button type="button" className="secondary" onClick={()=>copy(false)}>{t.copySubject}</button>{' '}<a href={'mailto:'+encodeURIComponent(recipient.trim())+'?subject='+encodeURIComponent(draft.subject)+'&body='+encodeURIComponent(draft.body)}>{t.draft}</a>{feedback&&<p role="status">{feedback}</p>}
 </details>;
}
