'use client';
import {createElement,useCallback,useEffect,useRef,useState} from 'react';
import {yappyCopy} from '../../lib/yappy-copy';
import {yappyTestScript,yappyLiveScript,type YappyHandoff,type YappyEnvironment} from '../../lib/yappy-types';
// Browser-safe types and fixed SDK URLs; credentials and provider calls remain on the server.
type State={due:number|null;pendingScholarship:boolean;released:boolean;order:{id:string;state:string;amount:number}|null};
type Button=HTMLElement&{eventPayment:(data:YappyHandoff)=>void;isButtonLoading:boolean};
const terminal=['executed','rejected','cancelled','expired','review'];
export function YappyPaymentPanel({registration,locale,mode}:{registration:string;locale:'en'|'es';mode:YappyEnvironment}){
 const t=yappyCopy[locale],test=mode!=='live';const[state,setState]=useState<State|null>(null),[amount,setAmount]=useState(''),[phone,setPhone]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[sdkReady,setSdkReady]=useState(false);
 const request=useRef(''),button=useRef<Button|null>(null),flight=useRef(false),form=useRef<HTMLFormElement|null>(null);
 const active=!!state?.order&&['creating','pending','unknown'].includes(state.order.state);
 const refresh=useCallback(async()=>{try{const r=await fetch('/api/yappy?registration='+registration,{cache:'no-store'});const b=await r.json();if(!r.ok){setMessage(b.error||'unavailable');return;}setState(b);}catch{setMessage('unavailable');}},[registration]);
 useEffect(()=>{void refresh();},[refresh]);
 useEffect(()=>{if(!active)return;const timer=setInterval(()=>{void refresh();},4000);return()=>clearInterval(timer);},[active,refresh]);
 useEffect(()=>{if(state?.due!==null&&state?.due!==undefined)setAmount((state.due/100).toFixed(2));},[state?.due]);
 useEffect(()=>{if(state?.order&&terminal.includes(state.order.state))request.current='';},[state?.order?.state]);
 const start=useCallback(async()=>{
  if(flight.current||active||form.current&&!form.current.reportValidity())return;flight.current=true;setBusy(true);setMessage('');
  try{
   request.current ||= crypto.randomUUID();
   const r=await fetch('/api/yappy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({registration,request:request.current,amount,phone})});const b=await r.json();
   if(!r.ok){setMessage(b.error==='balance'?'balanceError':b.error||'unavailable');await refresh();return;}
   if(b.handoff){if(!button.current||typeof button.current.eventPayment!=='function')throw Error();button.current.eventPayment(b.handoff);}
   await refresh();
  }catch{setMessage('unavailable');await refresh();}finally{flight.current=false;setBusy(false);}
 },[active,registration,amount,phone,refresh]);
 useEffect(()=>{
  if(mode==='simulation')return;
  const src=mode==='test'?yappyTestScript:yappyLiveScript;let script=document.querySelector<HTMLScriptElement>('script[data-pdv-yappy]');
  const ready=()=>setSdkReady(true),failed=()=>setMessage('script');
  if(customElements.get('btn-yappy'))setSdkReady(true);
  if(!script){script=document.createElement('script');script.type='module';script.src=src;script.dataset.pdvYappy='1';script.addEventListener('load',ready);script.addEventListener('error',failed);document.head.appendChild(script);}else{script.addEventListener('load',ready);script.addEventListener('error',failed);}
  return()=>{script?.removeEventListener('load',ready);script?.removeEventListener('error',failed);};
 },[mode]);
 useEffect(()=>{
  const el=button.current;if(!el||!sdkReady)return;
  const clicked=()=>{void start();},finished=()=>{setMessage('event');void refresh();},failed=()=>{setMessage('unavailable');void refresh();},online=(event:Event)=>{if((event as CustomEvent).detail===false)setMessage('offline');};
  el.addEventListener('eventClick',clicked);el.addEventListener('eventSuccess',finished);el.addEventListener('eventError',failed);el.addEventListener('isYappyOnline',online);
  return()=>{el.removeEventListener('eventClick',clicked);el.removeEventListener('eventSuccess',finished);el.removeEventListener('eventError',failed);el.removeEventListener('isYappyOnline',online);};
 },[sdkReady,start,refresh]);
 useEffect(()=>{if(button.current&&sdkReady)button.current.isButtonLoading=busy;},[busy,sdkReady]);
 async function simulate(status:string){if(flight.current||!state?.order)return;flight.current=true;setBusy(true);setMessage('');try{const r=await fetch('/api/yappy/simulate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({registration,order:state.order.id,status})});if(!r.ok)setMessage('unavailable');await refresh();}catch{setMessage('unavailable');}finally{flight.current=false;setBusy(false);}}
 return <section className="card"><h2>{t.title}</h2>{test&&<><p className="notice"><strong>{mode==='simulation'?t.simulation:t.test}</strong></p><p>{t.testHelp}</p></>}
 {state&&<><p>{test?t.balance:t.realBalance}: <strong>{state.due===null?'—':new Intl.NumberFormat(locale==='es'?'es-PA':'en-US',{style:'currency',currency:'USD'}).format(state.due/100)}</strong></p>
 {state.pendingScholarship&&<p>{t.scholarship}</p>}
 {!state.pendingScholarship&&!state.released&&state.due!==null&&state.due>0&&<form ref={form} onSubmit={e=>{e.preventDefault();if(mode==='simulation')void start();}}>
 <label>{t.amount}<input aria-label={t.amount} type="number" min="0.01" max={(state.due/100).toFixed(2)} step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} required disabled={busy||active}/></label>
 {mode!=='simulation'&&<label>{t.phone}<input aria-label={t.phone} inputMode="numeric" pattern="[0-9]{8}" maxLength={8} value={phone} onChange={e=>setPhone(e.target.value)} required disabled={busy||active}/></label>}
 {mode==='simulation'?<button disabled={busy||active}>{t.start}</button>:createElement('btn-yappy',{theme:'blue',ref:button})}
 </form>}
 {state.order&&<p role="status">{t[state.order.state as keyof typeof t]||t.unavailable} <code>{state.order.id}</code></p>}
 {mode==='simulation'&&state.order&&['pending','unknown'].includes(state.order.state)&&<div className="actions">{([['E',t.approve],['R',t.reject],['C',t.cancel],['X',t.expire]] as const).map(([status,label])=><button key={status} disabled={busy} onClick={()=>void simulate(status)}>{label}</button>)}</div>}
 </>}
 <p role="status" aria-live="polite">{message?t[message as keyof typeof t]||t.unavailable:''}</p><button type="button" disabled={busy} onClick={()=>void refresh()}>{t.refresh}</button>
 </section>;
}
