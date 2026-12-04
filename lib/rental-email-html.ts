import {emailLink,emailLogoUrl,defaultRentalLogoUrl} from './rental-email.ts';
import {rentalPaymentCopy} from './rental-payment-copy.ts';
import {rentalPricingCopy} from './rental-pricing-copy.ts';
export type InvitationLinks={catalog:string;inquiry:string;locale:'en'|'es'};
export type EmailBranding={locale:'en'|'es';type:'invitation'|'quote'|'receipt';logoUrl?:string};
const escape=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
// Format edited plain text; never interpret typed or pasted text as HTML.
export function rentalEmailHtml(body:string,links:InvitationLinks|null,branding?:EmailBranding){
 const locale=branding?.locale??links?.locale??'en',type=branding?.type??(links?'invitation':'quote');
 const labels=locale==='es'?{catalog:'Ver catálogo',inquiry:'Solicitar una cotización',invitation:'Bienvenidos al campamento',footer:'Alquileres de campamento'}:{catalog:'View catalog',inquiry:'Request a quote',invitation:'Welcome to camp',footer:'Camp rentals'};
 const payment=rentalPaymentCopy[locale],price=rentalPricingCopy[locale],title=type==='invitation'?labels.invitation:type==='quote'?payment.quote:payment.receipt;
 const line=(value:string)=>{
  if(!links)return escape(value);
  let html='',cursor=0;
  for(const match of value.matchAll(/https?:\/\/[^\s<>"']+/g)){
   const url=match[0],index=match.index!;html+=escape(value.slice(cursor,index));
   const label=url===links.catalog?labels.catalog:url===links.inquiry?labels.inquiry:url;
   const button=url===links.catalog||url===links.inquiry;
   const style=button?'display:inline-block;background-color:#064d61;color:#ffffff;border:1px solid #064d61;padding:12px 18px;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;text-decoration:none;':'color:#064d61;text-decoration:underline;';
   html+=emailLink(url)?'<a href="'+escape(url)+'" target="_blank" rel="noopener noreferrer" style="'+style+'">'+escape(label)+'</a>':escape(url);cursor=index+url.length;
  }
  return html+escape(value.slice(cursor));
 };
 const headings=new Set<string>([payment.schedule,price.title,payment.services,payment.terms]);
 const fields=new Set<string>([payment.reference,payment.arrival,payment.departure,payment.people,payment.total,payment.receipt,payment.payment,payment.date,payment.paid,payment.balance,payment.next,payment.reservation,payment.installment,payment.final,locale==='es'?'Método de pago':'Payment method']);
 const totals=new Set<string>([payment.total,payment.payment,payment.paid,payment.balance,payment.next]);
 const content=body.replace(/\r\n/g,'\n').split(/\n\s*\n/).map(paragraph=>{
  if(type==='invitation')return '<p style="margin:0 0 18px;font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#223447;">'+paragraph.split('\n').map(line).join('<br>')+'</p>';
  const rows=paragraph.split('\n').map(value=>{
   if(headings.has(value))return '<tr><td colspan="2" style="padding:12px 0 8px;font-size:18px;font-weight:bold;color:#064d61;">'+escape(value)+'</td></tr>';
   if(value.startsWith(payment.voidEmail))return '<tr><td colspan="2" style="padding:14px;background-color:#fff0ee;color:#8a241c;font-weight:bold;">'+escape(value)+'</td></tr>';
   const colon=value.indexOf(':'),label=value.slice(0,colon),field=colon>0&&fields.has(label),highlight=totals.has(label);
   if(field)return '<tr><td valign="top" style="width:44%;padding:10px 12px;border-bottom:1px solid #dce5eb;background-color:'+(highlight?'#e7f0f2':'#f5f7fa')+';font-weight:bold;">'+escape(label)+'</td><td valign="top" style="padding:10px 12px;border-bottom:1px solid #dce5eb;background-color:'+(highlight?'#e7f0f2':'#ffffff')+';'+(highlight?'font-weight:bold;':'')+'">'+escape(value.slice(colon+1).trim())+'</td></tr>';
   return '<tr><td colspan="2" style="padding:3px 0;">'+escape(value)+'</td></tr>';
  }).join('');
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#223447;margin-bottom:18px;">'+rows+'</table>';
 }).join('');
 const logoUrl=branding?.logoUrl||defaultRentalLogoUrl;
 const logo=emailLogoUrl(logoUrl)?'<img src="'+escape(logoUrl)+'" width="250" alt="Palabra de Vida Panamá" style="display:block;width:250px;max-width:100%;height:auto;border:0;">':'<span style="font-family:Arial,sans-serif;font-size:26px;line-height:1.2;font-weight:bold;color:#064d61;">Palabra de Vida</span><br><span style="font-family:Arial,sans-serif;font-size:15px;color:#4b6074;">Panamá</span>';
 return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#eff3f7" style="width:100%;background-color:#eff3f7;"><tr><td align="center" style="padding:20px 8px;"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #ccd8e3;"><tr><td style="padding:26px 28px;">'+logo+'</td></tr><tr><td bgcolor="#064d61" style="background-color:#064d61;padding:22px 28px;font-family:Arial,sans-serif;color:#ffffff;font-size:24px;line-height:1.3;font-weight:bold;">'+escape(title)+'</td></tr><tr><td style="padding:28px;">'+content+'</td></tr><tr><td bgcolor="#e7f0f2" style="background-color:#e7f0f2;border-top:1px solid #ccd8e3;padding:18px 28px;font-family:Arial,sans-serif;font-size:13px;line-height:1.6;color:#4b6074;"><strong style="color:#064d61;">Palabra de Vida Panamá</strong><br>'+escape(labels.footer)+'</td></tr></table></td></tr></table>';
}
