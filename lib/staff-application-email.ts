import {applicationNextStep,applicationWorkflow,type ApplicationProgress} from './staff-application-workflow.ts';
import {staffApplicationText} from './staff-application-copy.ts';
import {defaultRentalLogoUrl,emailLink} from './rental-email.ts';
type EmailApplication=ApplicationProgress&{id:string;season:number;role:string;public_note:string};
const escape=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function staffApplicationEmail(app:EmailApplication,locale:'en'|'es',returnLink:string){
 if(!emailLink(returnLink))throw Error('invalidLink');
 const url=new URL(returnLink);
 if(url.pathname!==`/${locale}/staff/apply`||url.searchParams.get('id')!==app.id||!/^[-\w]{43}$/.test(url.searchParams.get('key')??''))throw Error('invalidLink');
 const status=applicationWorkflow(app).status,t=(key:string)=>staffApplicationText(locale,key);
 const title=locale==='en'?'Staff application update':'Actualización de tu solicitud para servir';
 const greeting=locale==='en'?'Hello':'Hola',name=[app.data.first,app.data.last].filter(Boolean).join(' ');
 const statusLabel=status==='approved'?(locale==='en'?'Approved — complete requirements':'Aprobada — completar requisitos'):t(status);
 const note=app.public_note.trim();
 const body=[`${greeting} ${name},`,locale==='en'?`Here is an update on your ${app.season} application to serve as ${t(app.role)}.`:`Esta es una actualización de tu solicitud de ${app.season} para servir como ${t(app.role)}.`,`${locale==='en'?'Status':'Estado'}: ${statusLabel}`,applicationNextStep(app,locale),...(note?[`${locale==='en'?'Message from Camp Leadership':'Mensaje de la dirección'}:\n${note}`]:[]),`${locale==='en'?'Your private return link':'Tu enlace privado para volver'}:\n${returnLink}`,locale==='en'?'Keep this link private. It lets you view your application, check its status, and complete any requested next steps. It expires 90 days after it is generated. If it expires, contact camp for a replacement.':'Guarda este enlace en privado. Te permite consultar tu solicitud y su estado, y completar los pasos solicitados. Vence 90 días después de su creación. Si vence, contacta al campamento para solicitar otro.',locale==='en'?'Camp Leadership\nPalabra de Vida Panamá':'Dirección del campamento\nPalabra de Vida Panamá'].join('\n\n');
 const subject=`${title} — ${app.season}`;
 return{subject,body,html:staffApplicationEmailHtml(body,locale,returnLink)};
}
export function staffApplicationEmailHtml(body:string,locale:'en'|'es',returnLink:string){
 if(!emailLink(returnLink))throw Error('invalidLink');
 const title=locale==='en'?'Staff application update':'Actualización de tu solicitud para servir';
 const linkLabel=locale==='en'?'Open your application':'Abrir tu solicitud';
 const content=body.split('\n\n').map(p=>'<p style="margin:0 0 18px;">'+p.split('\n').map(line=>line===returnLink?`<a href="${escape(returnLink)}" style="color:#064d61;font-weight:bold;">${linkLabel}</a>`:escape(line)).join('<br>')+'</p>').join('');
 const html=`<table role="presentation" width="100%" style="font-family:Arial,sans-serif;background:#eff3f7;"><tr><td align="center" style="padding:20px;"><table role="presentation" width="600" style="width:100%;max-width:600px;background:#fff;color:#223447;"><tr><td style="padding:24px;"><img src="${defaultRentalLogoUrl}" width="250" alt="Palabra de Vida Panamá" style="max-width:100%;height:auto;"></td></tr><tr><td style="background:#064d61;color:#fff;padding:20px;font-size:24px;font-weight:bold;">${escape(title)}</td></tr><tr><td style="padding:24px;font-size:16px;line-height:1.6;">${content}</td></tr></table></td></tr></table>`;
 return html;
}
