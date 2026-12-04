import type {Database} from './database';
export type RentalEmailSettings={revision:number;catalog_url:string;inquiry_url:string;logo_url?:string};
export const defaultRentalLogoUrl='https://give.wol.org/images/WOL_logo_horizontal_65px.fw.png';
export const defaultRentalEmailSettings:RentalEmailSettings={revision:0,catalog_url:'https://hubs.ly/Q04CqJz_0',inquiry_url:'',logo_url:''};
export function emailLink(value:string,allowEmpty=false){
 if(allowEmpty&&!value)return true;
 if(value.length>2000||/[\r\n\u0000-\u0020]/.test(value))return false;
 try{const url=new URL(value);return !url.username&&!url.password&&(url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname));}catch{return false;}
}
export function emailLogoUrl(value:string){
 if(!value)return true;
 if(!emailLink(value))return false;
 const url=new URL(value),host=url.hostname.toLowerCase();
 return url.protocol==='https:'&&!['localhost','[::1]','[::]'].includes(host)&&!host.endsWith('.localhost')&&!host.endsWith('.local')&&!/^(?:127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host);
}

export function invitationInquiryUrl(value:string,locale:'en'|'es'){
 if(!emailLink(value))throw Error('link');const url=new URL(value);
 url.pathname=url.pathname.replace(/\/(en|es)\/rentals\/inquire\/?$/,'/'+locale+'/rentals/inquire');return url.href;
}
export function rentalInvitation({locale,organization,name,email,catalog,inquiry}:{locale:'en'|'es';organization:string;name:string;email:string;catalog:string;inquiry:string}){
 if(!organization.trim()||organization.length>160||!name.trim()||name.length>160||!/^\S+@\S+\.\S+$/.test(email.trim())||email.length>254||/[\r\n]/.test(organization+name+email)||!emailLink(catalog))throw Error('details');
 const inquiryUrl=invitationInquiryUrl(inquiry,locale),org=organization.trim(),recipient=name.trim();
 const subject=locale==='es'?'Campamento Palabra de Vida — Consulta de alquiler para '+org:'Palabra de Vida Camp — Rental inquiry for '+org;
 const body=locale==='es'?`Hola ${recipient},

¡Gracias por considerar el Campamento Palabra de Vida Panamá para ${org}!

Será un gusto recibir a tu grupo para un retiro, campamento, seminario, congreso, taller u otra actividad especial. Nuestro campamento ofrece un entorno natural, instalaciones cómodas, deliciosa comida y un equipo dispuesto a servirles.

Te compartimos nuestro catálogo para conocer las instalaciones y servicios:
${catalog}

Para solicitar una cotización, completa nuestro formulario de consulta de alquiler. Con esta información revisaremos la disponibilidad y prepararemos una propuesta para tu grupo:
${inquiryUrl}

El envío de la consulta no reserva fechas ni confirma una contratación.

¡Esperamos darles la bienvenida muy pronto!

Palabra de Vida Panamá`:`Hello ${recipient},

Thank you for considering Palabra de Vida Camp Panama for ${org}!

We would be delighted to welcome your group for a retreat, camp, seminar, conference, workshop or another special activity. Our camp offers a natural setting, comfortable facilities, delicious food and a team ready to serve you.

Explore our facilities and services in our catalog:
${catalog}

To request a quote, please complete our rental inquiry form. We will review availability and prepare a proposal for your group:
${inquiryUrl}

Submitting an inquiry does not reserve dates or confirm a booking.

We look forward to welcoming you!

Palabra de Vida Panama`;
 return {subject,body,links:{catalog,inquiry:inquiryUrl,locale}};
}
export async function rentalEmailSettings(db:Database):Promise<RentalEmailSettings>{return (await db.query<RentalEmailSettings>('SELECT revision,catalog_url,inquiry_url,logo_url FROM rental_email_settings WHERE id=true')).rows[0]??{...defaultRentalEmailSettings};}
export async function writeRentalEmailSettings(db:Database,form:FormData){
 const read=(k:string)=>String(form.get(k)??'').trim(),revision=Number(read('revision')),catalog=read('catalog'),inquiry=read('inquiry'),actor=read('actor'),logo=form.has('logo')?read('logo'):undefined;
 if(logo!==undefined&&!emailLogoUrl(logo))return {status:'invalid' as const};
 if(!/^\d+$/.test(read('revision'))||!Number.isSafeInteger(revision)||revision<0||!emailLink(catalog)||!emailLink(inquiry,true)||!actor||actor.length>160)return {status:'invalid' as const};
 await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['rental-email-settings']);
 const current=await rentalEmailSettings(db);if(current.revision!==revision)return {status:'stale' as const};
 const settings={revision:revision+1,catalog_url:catalog,inquiry_url:inquiry,logo_url:logo??current.logo_url??''};
 await db.query(`INSERT INTO rental_email_settings(id,revision,catalog_url,inquiry_url,recorded_by,logo_url) VALUES(true,$1,$2,$3,$4,$5)
 ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,catalog_url=excluded.catalog_url,inquiry_url=excluded.inquiry_url,recorded_by=excluded.recorded_by,recorded_at=CURRENT_TIMESTAMP,logo_url=excluded.logo_url`,[settings.revision,catalog,inquiry,actor,settings.logo_url]);
 await db.query('INSERT INTO rental_email_settings_history(revision,catalog_url,inquiry_url,recorded_by,logo_url) VALUES($1,$2,$3,$4,$5)',[settings.revision,catalog,inquiry,actor,settings.logo_url]);
 return {status:'saved' as const,settings};
}
