'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {couponPresets,couponFields,type CouponLayout} from '../../../../../lib/coupon-layout';
import {couponCopy} from '../../../../../lib/coupon-copy';
import type {TemplateOption} from '../coupon-controls';
type Template=TemplateOption&{family_id:string;layout:CouponLayout};
export function CouponTemplateEditor({locale,templates,editable}:{locale:'en'|'es';templates:Template[];editable:boolean}){
 const t=couponCopy[locale],router=useRouter(),canvas=useRef<HTMLCanvasElement>(null);
 const[layout,setLayout]=useState<CouponLayout>(structuredClone(couponPresets.children)),[family,setFamily]=useState(''),[name,setName]=useState(''),[group,setGroup]=useState(''),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function preview(){
  if(!file){setMessage('imageError');return;}setMessage('');const url=URL.createObjectURL(file);
  try{await document.fonts.load('bold 20px "Coupon Sans"');const im=new Image();im.src=url;await im.decode();const c=canvas.current!;c.width=im.width;c.height=im.height;const ctx=c.getContext('2d')!;ctx.drawImage(im,0,0);const values={week:locale==='es'?'12–16 DE ENERO DE 2027':'JANUARY 12–16, 2027',code:'DEMO2345',amount:'15.00',expiration:'26/DIC/2026'};
   for(const key of couponFields){const f=layout[key];let size=f.size;ctx.fillStyle=f.color;ctx.textAlign='center';ctx.textBaseline='middle';do{ctx.font=`bold ${size}px "Coupon Sans"`;if(ctx.measureText(values[key]).width<=f.width)break;size--;}while(size>=10);ctx.fillText(values[key],f.x+f.width/2,f.y+f.height/2,f.width);ctx.strokeStyle='#008AAB';ctx.strokeRect(f.x,f.y,f.width,f.height);}
  }catch{setMessage('imageError');}finally{URL.revokeObjectURL(url);}
 }
 async function toggle(item:Template){setBusy(true);setMessage('');try{const r=await fetch('/api/scholarship-coupons',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'retire',id:item.id,active:!item.active})});if(!r.ok){setMessage('unavailable');return;}router.refresh();}catch{setMessage('unavailable');}finally{setBusy(false);}}
 const families=[...new Map(templates.map(item=>[item.family_id,templates.find(t=>t.family_id===item.family_id)!])).values()];
 return <>
 {editable&&<section className="card coupon-template-editor"><h2>{t.upload}</h2><p>{t.editorHelp}</p><form onSubmit={async e=>{e.preventDefault();setBusy(true);setMessage('');try{const form=new FormData(e.currentTarget);form.set('layout',JSON.stringify(layout));const r=await fetch('/api/scholarship-coupons',{method:'POST',body:form});const result=await r.json();setMessage(r.ok?'saved':result.error);if(r.ok)router.refresh();}catch{setMessage('unavailable');}finally{setBusy(false);}}}>
 <fieldset disabled={busy}><div className="grid">
 <label>{t.family}<select name="family" value={family} onChange={e=>{setFamily(e.target.value);const item=templates.find(item=>item.family_id===e.target.value);if(item){setName(item.name);setGroup(item.age_group);setLayout(structuredClone(item.layout));}}}><option value="">{t.newFamily}</option>{families.map(item=><option value={item.family_id} key={item.family_id}>{item.name}</option>)}</select></label>
 <label>{t.name}<input name="name" maxLength={100} required value={name} onChange={e=>setName(e.target.value)}/></label><label>{t.group}<input name="ageGroup" maxLength={100} value={group} onChange={e=>setGroup(e.target.value)}/></label>
 <label>{t.actor}<input name="actor" required maxLength={100}/></label>
 <label>{t.image}<input name="image" type="file" required accept="image/png,image/jpeg" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
 <label>{t.preset}<select defaultValue="children" onChange={e=>setLayout(structuredClone(couponPresets[e.target.value as 'children'|'youth']))}><option value="children">{t.children}</option><option value="youth">{t.youth}</option></select></label></div>
 <div className="table-scroll"><table><thead><tr><th>{t.selection}</th>{(['x','y','width','height','size','color'] as const).map(k=><th key={k}>{t[k]}</th>)}</tr></thead><tbody>{couponFields.map(key=><tr key={key}><th>{t[key]}</th>{(['x','y','width','height','size','color'] as const).map(prop=><td key={prop}><input aria-label={t[key]+' '+t[prop]} type={prop==='color'?'color':'number'} min={prop==='size'?10:0} max={prop==='size'?120:2000} required value={layout[key][prop]} onChange={e=>setLayout({...layout,[key]:{...layout[key],[prop]:prop==='color'?e.target.value:Number(e.target.value)}})}/></td>)}</tr>)}</tbody></table></div>
 <div className="actions"><button type="button" onClick={()=>void preview()}>{t.preview}</button><button>{t.upload}</button></div></fieldset></form><p role="status">{message?t[message as keyof typeof t]??t.unavailable:''}</p><p>{t.sample}</p><canvas ref={canvas} className="coupon-preview" aria-label={t.preview}/></section>}
 <section className="card"><h2>{t.templates}</h2><p>{t.updatedDesign}</p>{templates.map(item=><details key={item.id}><summary>{item.name} — {t.version} {item.version} — {item.age_group} — {item.active?t.active:t.retired}</summary><img className="coupon-preview" src={'/api/scholarship-coupons?image='+item.id} alt={item.name}/>{editable&&<button disabled={busy} onClick={()=>void toggle(item)}>{item.active?t.retire:t.restore}</button>}</details>)}</section>
 </>;
}
