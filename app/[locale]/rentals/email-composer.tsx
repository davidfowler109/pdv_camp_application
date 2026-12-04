'use client';
import {useActionState,useEffect,useRef,useState} from 'react';
import {rentalInvitation,type RentalEmailSettings} from '../../../lib/rental-email';
import {rentalEmailHtml,type InvitationLinks} from '../../../lib/rental-email-html';
import {rentalEmailCopy} from '../../../lib/rental-email-copy';
import {saveEmailSettings} from './email-actions';
type Customer={id:string;name:string;contact:string;email:string};
export function RentalEmailComposer({locale,customers,settings,initialCustomer}:{locale:'en'|'es';customers:Customer[];settings:RentalEmailSettings;initialCustomer?:string}){
 const t=rentalEmailCopy[locale],initial=customers.find(c=>c.id===initialCustomer);
 const [customer,setCustomer]=useState(initial?.id??''),[organization,setOrganization]=useState(initial?.name??''),[name,setName]=useState(initial?.contact??''),[email,setEmail]=useState(initial?.email??''),[language,setLanguage]=useState<'en'|'es'>(locale);
 const [origin,setOrigin]=useState(''),[config,setConfig]=useState(settings),[catalog,setCatalog]=useState(settings.catalog_url),[inquiry,setInquiry]=useState(settings.inquiry_url),[logo,setLogo]=useState(settings.logo_url??''),[previewLogo,setPreviewLogo]=useState(settings.logo_url??'');
 const [result,action,busy]=useActionState(saveEmailSettings,null),message=useRef<HTMLParagraphElement>(null),preview=useRef<HTMLDivElement>(null),bodyControl=useRef<HTMLTextAreaElement>(null);
 const [mode,setMode]=useState<'text'|'html'>('html'),[previewLinks,setPreviewLinks]=useState<InvitationLinks>({catalog:'',inquiry:'',locale}),htmlControl=useRef<HTMLDivElement>(null);
 const [subject,setSubject]=useState(''),[body,setBody]=useState(''),[built,setBuilt]=useState(''),[feedback,setFeedback]=useState(''),[problem,setProblem]=useState('');
 useEffect(()=>setOrigin(window.location.origin),[]);
 useEffect(()=>{if(result?.status==='saved'&&result.settings)setConfig(result.settings);if(result)message.current?.focus();},[result]);
 const inquiryUrl=config.inquiry_url||(origin?origin+'/'+language+'/rentals/inquire':'');
 const fingerprint=JSON.stringify([organization,name,email,language,config.catalog_url,inquiryUrl,config.logo_url]);
 const local=/http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(body);
 const html=rentalEmailHtml(body,previewLinks,{locale:previewLinks.locale,type:'invitation',logoUrl:previewLogo});
 async function copy(value:string,isBody:boolean){
  if(isBody&&mode==='html'){
   try{await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob([body],{type:'text/plain'})})]);setFeedback(t.copied);return;}
   catch{
    try{await navigator.clipboard.writeText(body);setFeedback(t.plainCopy);return;}
    catch{if(htmlControl.current){const range=document.createRange();range.selectNodeContents(htmlControl.current);const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range);}setFeedback(t.manualHtml);return;}
   }
  }
  try{await navigator.clipboard.writeText(value);setFeedback(t.copied);}catch{setFeedback(t.failed);if(isBody){bodyControl.current?.focus();bodyControl.current?.select();}}
 }
 return <details className="card" open={Boolean(initial)}><summary>{t.title}</summary><p>{t.help}</p>
  <form onSubmit={event=>{event.preventDefault();setProblem('');setFeedback('');try{const draft=rentalInvitation({locale:language,organization,name,email,catalog:config.catalog_url,inquiry:inquiryUrl});setSubject(draft.subject);setBody(draft.body);setPreviewLinks(draft.links);setPreviewLogo(config.logo_url??'');setBuilt(fingerprint);setTimeout(()=>preview.current?.focus(),0);}catch{setProblem(t.details);}}}>
   <label>{t.customer}<select value={customer} onChange={e=>{const id=e.target.value,c=customers.find(c=>c.id===id);setCustomer(id);setOrganization(c?.name??'');setName(c?.contact??'');setEmail(c?.email??'');setFeedback('');}}><option value="">{t.newContact}</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name} · {c.contact}</option>)}</select></label>
   <div className="grid"><label>{t.organization}<input required maxLength={160} value={organization} onChange={e=>setOrganization(e.target.value)}/></label><label>{t.name}<input required maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label><label>{t.email}<input type="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{t.language}<select value={language} onChange={e=>setLanguage(e.target.value as 'en'|'es')}><option value="es">Español</option><option value="en">English</option></select></label></div>
   {problem&&<p role="alert">{problem}</p>}<button>{built?t.regenerate:t.generate}</button>
  </form>
  {built&&<div ref={preview} tabIndex={-1}><p>{t.edited}</p>{built!==fingerprint&&<p className="notice">{t.changed}</p>}{local&&<p className="notice">{t.local}</p>}
   <label>{t.subject}<input value={subject} onChange={e=>{setSubject(e.target.value);setFeedback('');}}/></label><label>{t.format}<select value={mode} onChange={e=>{setMode(e.target.value as 'text'|'html');setFeedback('');}}><option value="text">{t.textMode}</option><option value="html">{t.htmlMode}</option></select></label><p>{t.htmlHelp}</p>
   {mode==='text'?<label>{t.body}<textarea ref={bodyControl} rows={22} value={body} onChange={e=>{setBody(e.target.value);setFeedback('');}}/></label>:<div ref={htmlControl} className="card rental-email-preview" role="region" aria-label={t.htmlMode} dangerouslySetInnerHTML={{__html:html}}/>}
   <button type="button" onClick={()=>copy(body,true)}>{t.copy}</button>{' '}<button type="button" className="secondary" onClick={()=>copy(subject,false)}>{t.copySubject}</button>{' '}
   <a href={'mailto:'+encodeURIComponent(email.trim())+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)}>{t.draft}</a>
   {feedback&&<p role="status">{feedback}</p>}
  </div>}
  <details><summary>{t.settings}</summary><form action={action}><input name="revision" type="hidden" value={config.revision}/><div className="grid"><label>{t.catalog}<input name="catalog" type="url" required maxLength={2000} value={catalog} onChange={e=>setCatalog(e.target.value)}/></label><label>{t.inquiry}<input name="inquiry" type="url" maxLength={2000} placeholder={origin?origin+'/'+locale+'/rentals/inquire':''} value={inquiry} onChange={e=>setInquiry(e.target.value)}/></label><label>{t.logo}<input name="logo" type="url" maxLength={2000} placeholder="https://..." value={logo} onChange={e=>setLogo(e.target.value)}/></label></div><p>{t.logoHelp}</p><p>{t.automatic}</p><label>{t.actor}<input name="actor" required maxLength={160}/></label><button disabled={busy}>{t.save}</button>{result&&<p ref={message} tabIndex={-1} role={result.status==='saved'?'status':'alert'}>{t[result.status]}</p>}</form></details>
 </details>;
}
