'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {couponCopy} from '../../../../lib/coupon-copy';
export type TemplateOption={id:string;name:string;version:number;age_group:string;active:boolean};
export type PackageOption={id:string;created_at:string;template_name:string;version:number;locale:string};
const endpoint='/api/scholarship-coupons';
export function WeekCouponSelector({locale,week,selected,templates}:{locale:'en'|'es';week:number;selected:string|null;templates:TemplateOption[]}){
 const t=couponCopy[locale],router=useRouter();const[value,setValue]=useState(selected??''),[expected,setExpected]=useState(selected??''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 return <section className="card"><h2>{t.selection}</h2><p>{t.help}</p><form onSubmit={async e=>{e.preventDefault();setBusy(true);setMessage('');try{const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'select',week,template:value,expected})});const body=await r.json();if(!r.ok){setMessage(body.error);return;}setExpected(value);setMessage('saved');router.refresh();}catch{setMessage('unavailable');}finally{setBusy(false);}}}>
 <label>{t.selection}<select disabled={busy} value={value} onChange={e=>setValue(e.target.value)}><option value="">{t.none}</option>{templates.filter(item=>item.active||item.id===selected).map(item=><option key={item.id} value={item.id}>{item.name} — {t.version} {item.version}{item.age_group?' — '+item.age_group:''}{item.active?'':' — '+t.retired}</option>)}</select></label>
 <button disabled={busy}>{t.save}</button><p role="status">{message?t[message as keyof typeof t]??t.unavailable:''}</p></form><a href={'/'+locale+'/intake/scholarships/templates'}>{t.manage}</a></section>;
}
export function BatchCouponControls({locale,batch,season,templates,packages}:{locale:'en'|'es';batch:string;season:boolean;templates:TemplateOption[];packages:PackageOption[]}){
 const t=couponCopy[locale],router=useRouter();const[template,setTemplate]=useState(''),[actor,setActor]=useState(''),[couponLocale,setCouponLocale]=useState<'en'|'es'>(locale),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[download,setDownload]=useState('');
 return <div className="coupon-batch"><h3>{t.generate}</h3><p>{t.batchHelp}</p><form onSubmit={async e=>{e.preventDefault();setBusy(true);setMessage('');setDownload('');try{const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'generate',locale:couponLocale,batch,template,actor})});const result=await r.json();if(!r.ok){setMessage(result.error);return;}setDownload(result.id);router.refresh();}catch{setMessage('unavailable');}finally{setBusy(false);}}}>
 {season&&<><p>{t.seasonHelp}</p><label>{t.selection}<select required value={template} onChange={e=>setTemplate(e.target.value)} disabled={busy}><option value="">{t.none}</option>{templates.filter(item=>item.active).map(item=><option key={item.id} value={item.id}>{item.name} — {t.version} {item.version}</option>)}</select></label></>}
 <label>{t.language}<select value={couponLocale} onChange={e=>{setCouponLocale(e.target.value as 'en'|'es');setDownload('');setMessage('');}} disabled={busy}><option value="en">English</option><option value="es">Español</option></select></label><p className="muted">{t.languageHelp}</p>
 <label>{t.actor}<input required maxLength={100} value={actor} onChange={e=>setActor(e.target.value)} disabled={busy}/></label><button disabled={busy}>{busy?t.generating:t.generate}</button><p role="status" aria-live="polite">{message?t[message as keyof typeof t]??t.unavailable:''}</p></form>
 {download&&<p role="status"><a className="action-link" href={endpoint+'?package='+download}>{t.download}</a></p>}
 {packages.length>0&&<details><summary>{t.history} ({packages.length})</summary><ul>{packages.map(p=><li key={p.id}><a href={endpoint+'?package='+p.id}>{t.download}</a> — {p.template_name} — {t.version} {p.version} — {p.locale.toUpperCase()} — {new Date(p.created_at).toLocaleString(locale==='es'?'es-PA':'en-US',{timeZone:'America/Panama'})}</li>)}</ul><p>{t.updatedDesign}</p></details>}
 </div>;
}
