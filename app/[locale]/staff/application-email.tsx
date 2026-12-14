'use client';
import {useEffect,useRef,useState} from 'react';
import {staffApplicationEmail,staffApplicationEmailHtml} from '../../../lib/staff-application-email';
type App=Parameters<typeof staffApplicationEmail>[0];
const words={
 en:{title:'Prepare applicant email',help:'Review and copy this email into Outlook, or open a draft in your email app. Nothing is sent automatically. The draft uses the saved application status and applicant-facing message.',create:'Create return link and prepare email',warning:'This creates a new private return link, valid for 90 days, and replaces the previous one. Previously shared return links will stop working. Switching email language does not replace the link.',save:'Save the review before preparing or copying an email.',language:'Email language',recipient:'To',subject:'Subject',body:'Message',copy:'Copy formatted email',text:'Copy plain text',copySubject:'Copy subject',open:'Open email draft',copied:'Copied. Paste into your email.',failed:'Copy failed. Select and copy the message below.',preview:'Formatted email preview',missing:'Keep the private return link in the message before copying or opening the draft.'},
 es:{title:'Preparar correo al solicitante',help:'Revisa y copia este correo en Outlook, o abre un borrador en tu aplicación de correo. No se envía nada automáticamente. El borrador usa el estado y el mensaje al solicitante guardados.',create:'Crear enlace y preparar correo',warning:'Se crea un nuevo enlace privado, válido por 90 días, que reemplaza el anterior. Los enlaces de retorno compartidos anteriormente dejarán de funcionar. Cambiar el idioma del correo no reemplaza el enlace.',save:'Guarda la revisión antes de preparar o copiar un correo.',language:'Idioma del correo',recipient:'Para',subject:'Asunto',body:'Mensaje',copy:'Copiar correo con formato',text:'Copiar texto sin formato',copySubject:'Copiar asunto',open:'Abrir borrador de correo',copied:'Copiado. Pégalo en tu correo.',failed:'No se pudo copiar. Selecciona y copia el mensaje de abajo.',preview:'Vista previa del correo con formato',missing:'Conserva el enlace privado en el mensaje antes de copiar o abrir el borrador.'},
};
export function StaffApplicationEmail({app,locale,returnLink,disabled,createLink}:{app:App;locale:'en'|'es';returnLink:string;disabled:boolean;createLink:()=>Promise<unknown>}){
 const t=words[locale],[language,setLanguage]=useState(locale),[recipient,setRecipient]=useState(app.data.email??''),[drafts,setDrafts]=useState<Record<'en'|'es',ReturnType<typeof staffApplicationEmail>>|null>(null),[feedback,setFeedback]=useState('');
 const bodyInput=useRef<HTMLTextAreaElement>(null);
 const localizedLink=(lang:'en'|'es')=>{const url=new URL(returnLink);url.pathname=`/${lang}/staff/apply`;return url.href;};
 useEffect(()=>{setFeedback('');if(!returnLink){setDrafts(null);return;}setDrafts({en:staffApplicationEmail(app,'en',localizedLink('en')),es:staffApplicationEmail(app,'es',localizedLink('es'))});},[returnLink]);
 const draft=drafts?.[language],link=draft?localizedLink(language):'',valid=!!draft&&draft.body.includes(link),html=draft?staffApplicationEmailHtml(draft.body,language,link):'';
 async function copy(kind:'html'|'text'|'subject'){
  if(!draft||disabled||!valid)return;
  try{if(kind==='html')await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob([draft.body],{type:'text/plain'})})]);else await navigator.clipboard.writeText(kind==='subject'?draft.subject:draft.body);setFeedback(t.copied);}
  catch{setFeedback(t.failed);bodyInput.current?.focus();bodyInput.current?.select();}
 }
 return <details className="card no-print"><summary>{t.title}</summary><p>{t.help}</p><p className="notice">{t.warning}</p>{disabled&&<p role="status">{t.save}</p>}
  <button type="button" disabled={disabled} onClick={()=>void createLink()}>{t.create}</button>
  {draft&&<fieldset disabled={disabled}><div className="grid"><label>{t.recipient}<input type="email" value={recipient} onChange={e=>setRecipient(e.target.value)}/></label><label>{t.language}<select value={language} onChange={e=>{setLanguage(e.target.value as 'en'|'es');setFeedback('');}}><option value="en">English</option><option value="es">Español</option></select></label></div>
   <label>{t.subject}<input value={draft.subject} onChange={e=>setDrafts(d=>d?{...d,[language]:{...d[language],subject:e.target.value}}:d)}/></label>
   <label>{t.body}<textarea ref={bodyInput} rows={18} value={draft.body} onChange={e=>setDrafts(d=>d?{...d,[language]:{...d[language],body:e.target.value}}:d)}/></label>
   {!valid&&<p role="alert">{t.missing}</p>}<div className="actions"><button type="button" disabled={!valid} onClick={()=>void copy('html')}>{t.copy}</button><button type="button" disabled={!valid} onClick={()=>void copy('text')}>{t.text}</button><button type="button" disabled={!valid} onClick={()=>void copy('subject')}>{t.copySubject}</button>
   {valid&&!disabled&&<a href={'mailto:'+encodeURIComponent(recipient.trim())+'?subject='+encodeURIComponent(draft.subject)+'&body='+encodeURIComponent(draft.body)}>{t.open}</a>}</div>
   <p role="status">{feedback}</p><details><summary>{t.preview}</summary><div className="application-email-preview" dangerouslySetInnerHTML={{__html:html}}/></details>
  </fieldset>}
 </details>;
}
