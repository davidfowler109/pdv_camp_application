'use client';
import {useCallback,useEffect,useState,useRef,type FormEvent} from 'react';
import {usePendingFeedback} from '../pending-feedback';
import type {Locale} from '../../../lib/copy';
import {camperCleanupCopy} from '../../../lib/camper-cleanup-copy';

type Row=Record<string,string|number|boolean|null>;
type Data={archives:Row[];holds:Row[];files:Row[];batches:Row[];statistics:Row[]};
type Proposal={id:string;summary:{reduce:number;anonymize:number;blocked:number;limited:boolean}};
export function CamperCleanupPanel({locale,weeks,today}:{locale:Locale;weeks:{id:number;name:string}[];today:string}){
  const t=camperCleanupCopy[locale];
  const [week,setWeek]=useState(weeks[0]?.id??0),[asOf,setAsOf]=useState(today),[data,setData]=useState<Data|null>(null);
  const [proposal,setProposal]=useState<Proposal|null>(null),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  usePendingFeedback(busy);
  const request=useRef(0),submitting=useRef(false);
  const load=useCallback(async()=>{
    const sequence=++request.current;
    if(!week)return;
    const response=await fetch('/api/camper-cleanup?week='+week,{cache:'no-store'});
    if(sequence!==request.current)return;
    if(!response.ok){setData(null);setMessage(response.status===403?'denied':'unavailable');return;}
    const result=await response.json();if(sequence===request.current)setData(result);
  },[week]);
  useEffect(()=>{setData(null);setProposal(null);setConfirmed(false);load().catch(()=>setMessage('unavailable'));},[load]);
  async function post(body:Record<string,unknown>){
    const response=await fetch('/api/camper-cleanup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    const result=await response.json();
    if(!response.ok||result.status==='stale')throw Error(result.status||'unavailable');
    return result;
  }
  async function submit(event:FormEvent<HTMLFormElement>,op:string){
    event.preventDefault();if(submitting.current)return;submitting.current=true;
    const form=event.currentTarget,values=Object.fromEntries(new FormData(form));
    setBusy(true);setMessage('');
    try{
      if(op==='prepare'){setProposal(await post({op,week,asOf}));setConfirmed(false);}
      else if(op==='approve'){const result=await post({op,id:proposal?.id,confirmed});setProposal(null);setConfirmed(false);setMessage(result.status==='completed'?'completed':'saved');}
      else {await post({op,...values,archive:values.archive==='yes'});setProposal(null);setConfirmed(false);setMessage('saved');form.reset();}
      await load();
    }catch(error){const key=error instanceof Error?error.message:'unavailable';setMessage(key in t.messages?key:'unavailable');if(op==='approve'){setProposal(null);setConfirmed(false);}}
    finally{submitting.current=false;setBusy(false);}
  }
  const cell=(v:unknown)=>v===null||v===undefined?'—':String(v);
  return <section className="card"><h2>{t.title}</h2><p>{t.intro}</p><p>{t.rules}</p><p>{t.blockers}</p>
    {!!weeks.length&&<><label>{t.week}<select value={week} disabled={busy} onChange={e=>{setWeek(Number(e.target.value));setProposal(null);setConfirmed(false);}}>{weeks.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
      <form onSubmit={e=>submit(e,'prepare')}><fieldset disabled={busy}><label>{t.asOf}<input type="date" min="2000-01-01" max={today} value={asOf} required onChange={e=>{setAsOf(e.target.value);setProposal(null);setConfirmed(false);}}/></label><button>{t.prepare}</button></fieldset></form></>}
    {message&&<p role={message==='saved'||message==='completed'?'status':'alert'}>{t.messages[message as keyof typeof t.messages]}</p>}
    {proposal&&<form onSubmit={e=>submit(e,'approve')}><fieldset disabled={busy}><dl><dt>{t.reduce}</dt><dd>{proposal.summary.reduce}</dd><dt>{t.anonymize}</dt><dd>{proposal.summary.anonymize}</dd><dt>{t.blocked}</dt><dd>{proposal.summary.blocked}</dd></dl>
      {proposal.summary.limited&&<p>{t.limited}</p>}<label className="check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required/>{t.attest}</label><button disabled={!confirmed}>{t.approve}</button></fieldset></form>}
    <h3>{t.addHold}</h3><form onSubmit={e=>submit(e,'hold')}><fieldset disabled={busy||!week}>
      <label>{t.reference}<input name="reference" required maxLength={36}/></label><label className="check"><input type="checkbox" name="archive" value="yes"/>{t.archive}</label>
      <label>{t.category}<select name="category">{Object.entries(t.kinds).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label>{t.reason}<textarea name="reason" required maxLength={500}/></label><label>{t.review}<input type="date" name="reviewOn" required min={today}/></label><button>{t.addHold}</button>
    </fieldset></form>
    <h3>{t.holds}</h3>{data?.holds.length?data.holds.map(h=><article className="card" key={String(h.id)}><p>{cell(h.reference||h.archive_id)} · {t.kinds[h.category as keyof typeof t.kinds]} · {cell(h.review_on)} {h.overdue?t.overdue:''}</p><p>{cell(h.reason)}</p>
      <form onSubmit={e=>submit(e,'release')}><fieldset disabled={busy}><input type="hidden" name="id" value={String(h.id)}/><label>{t.releaseReason}<textarea name="reason" required maxLength={500}/></label><button>{t.release}</button></fieldset></form>
    </article>):<p>{t.noRows}</p>}
    <h3>{t.files}</h3>{data?.files.map(f=><p key={String(f.id)}><a href={'/api/signed-forms/'+f.registration_id+'/'+f.id}>{t.download}</a></p>)}
    <h3>{t.archives}</h3><p>{t.archiveHelp}</p><div className="roster-scroll"><table><thead><tr>{t.archiveHeaders.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{data?.archives.map(a=><tr key={String(a.id)}>{['id','initials','age_band','week_end','remove_on'].map(k=><td key={k}>{cell(a[k])}</td>)}</tr>)}</tbody></table></div>
    <h3>{t.history}</h3><ul>{data?.batches.map(b=><li key={String(b.id)}>{cell(b.as_of)} — {t.batchStatus[b.status as keyof typeof t.batchStatus]??cell(b.status)} — {cell(b.id)}</li>)}</ul>
    <h3>{t.stats}</h3><p>{t.statsHelp}</p><div className="roster-scroll"><table><thead><tr>{t.statsHeaders.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{data?.statistics.map((s,i)=><tr key={i}>{['season','week_id','age_band','registrations','confirmed','attended','departures','bus_arrivals','bus_departures'].map(k=><td key={k}>{cell(s[k])}</td>)}</tr>)}</tbody></table></div>
  </section>;
}
