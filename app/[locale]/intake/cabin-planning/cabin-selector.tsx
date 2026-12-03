"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {AppForm} from "../../app-form";
import {cabinPlanningCopy} from "../../../../lib/cabin-planning-copy";
import {facilitiesCopy} from "../../../../lib/facilities-copy";
import type {Locale} from "../../../../lib/copy";
import type {PlanningCabin} from "../../../../lib/cabin-planning";
import type {CabinGroupInput,CabinGroupResult,CabinGroupStatus} from "../../../../lib/cabin-group-save";

export function CabinSelector({locale,week,min,max,group,demand,rooms,revision,action}:{
  locale:Locale;week:number;min:number;max:number|null;group:"female"|"male";demand:number;
  rooms:(PlanningCabin&{beds:number})[];revision:number;action:(input:CabinGroupInput)=>Promise<CabinGroupResult>;
}) {
  const t=cabinPlanningCopy[locale],router=useRouter();
  const initial=rooms.filter(room=>room.plan_group===group&&room.plan_min===min&&room.plan_max===max).map(room=>room.id);
  const signature=JSON.stringify(initial);
  const [selected,setSelected]=useState(initial),[version,setVersion]=useState(revision),[dirty,setDirty]=useState(false);
  const [confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState<CabinGroupResult|null>(null);
  const saving=useRef(false),message=useRef<HTMLParagraphElement>(null);
  useEffect(()=>{
    if(!dirty){setSelected(JSON.parse(signature) as number[]);setVersion(revision);}
  },[revision,signature,dirty]);
  useEffect(()=>{if(result&&result.status!=="saved")message.current?.focus();},[result]);
  const chosen=rooms.filter(room=>selected.includes(room.id));
  const beds=chosen.filter(room=>!room.configured||room.open).reduce((sum,room)=>sum+room.beds,0);
  const changes=chosen.some(room=>room.configured&&(room.group!==group||room.min!==min||room.max!==max));
  const messages:Record<CabinGroupStatus,string>={saved:t.savedSelection,invalid:t.invalidSelection,denied:t.selectionDenied,stale:t.staleSelection,
    conflict:t.conflictSelection,occupied:t.occupiedSelection,facilityConflict:facilitiesCopy[locale].weekConflict,confirmChanges:t.confirmHint,datesNeeded:t.datesNeeded,unavailable:t.selectionUnavailable};
  const ageLabel=(lo:number|null|undefined,hi:number|null|undefined)=>lo==null?"—":hi==null?lo+"+":lo===hi?String(lo):lo+"–"+hi;
  return <details className="cabin-selector">
    <summary>{t.choose} ({initial.length})</summary>
    <AppForm busy={busy} onSubmit={event=>{
      event.preventDefault();if(saving.current)return;
      if(changes&&!confirmed){setResult({status:"confirmChanges"});return;}
      saving.current=true;setBusy(true);setResult(null);
      void action({week,min,max,group,rooms:selected,revision:version,confirmChanges:confirmed}).then(response=>{
        setResult(response);
        if(response.status==="saved") {
          setVersion(response.revision!);
          // Keep this view until refreshed props arrive, then accept the saved server selection.
          router.refresh();
        }
      }).catch(()=>setResult({status:"unavailable"})).finally(()=>{saving.current=false;setBusy(false);});
    }}>
      <p>{t.selectionHelp}</p>
      <p className="notice" aria-live="polite">{t.registered}: <strong>{demand}</strong> · {t.selectedCabins}: <strong>{selected.length}</strong> · {t.selectedBeds}: <strong>{beds}</strong><br/>
        {beds>=demand?t.spare:t.short}: <strong>{Math.abs(beds-demand)}</strong>
      </p>
      <div className="cabin-selector-options">{rooms.map(room=>{
        const same=room.plan_group===group&&room.plan_min===min&&room.plan_max===max;
        const other=!!room.plan_group&&!same;
        const unavailable=!room.inventory_active||(room.configured&&!room.open)||room.beds<=0;
        return <label className="cabin-selector-option" key={room.id}>
          <input type="checkbox" checked={selected.includes(room.id)} disabled={other||(unavailable&&!selected.includes(room.id))}
            onChange={event=>{const checked=event.currentTarget.checked;setSelected(values=>checked?[...values,room.id]:values.filter(id=>id!==room.id));setDirty(true);setConfirmed(false);setResult(null);}}/>
          <span><strong>{room.building} · {room.name}</strong><br/>{t.beds}: {room.beds}
            {other?<><br/><span className="badge warn">{t.designated}: {room.plan_group==="female"?t.girls:t.boys} · {ageLabel(room.plan_min,room.plan_max)}</span></>:unavailable?<><br/>{t.unavailableRoom}</>:<><br/>{room.configured?groupLabel(room.group)+" · "+ageLabel(room.min,room.max):t.available}</>}
            {room.leaders<2&&<><br/><small>{t.leaders}: {room.leaders} / 2</small></>}
            {room.needs_cleaning&&<><br/><small>{t.cleaning}</small></>}
          </span>
        </label>;
      })}</div>
      {changes&&<label className="check"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.currentTarget.checked)}/>{t.confirmLabel}</label>}
      <p className="muted">{t.releaseHelp}</p>
      {result&&<p ref={message} tabIndex={-1} className="notice" role={result.status==="saved"?"status":"alert"}>{messages[result.status]}</p>}
      <button disabled={busy}>{busy?t.savingSelection:t.saveSelection}</button>
      {result?.status==="saved"&&<button type="button" className="secondary" onClick={()=>{setDirty(false);setConfirmed(false);router.refresh();}}>{locale==="en"?"Done":"Listo"}</button>}
    </AppForm>
  </details>;
  function groupLabel(value:string|null){return value==="female"?t.girls:value==="male"?t.boys:t.unknown;}
}
