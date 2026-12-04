'use client';
import {useEffect,useRef,useState} from 'react';
import {checkFacilityDates} from './facility-date-action';
import type {FacilityDateItem} from '../../lib/facility-date-summary';
const copy={
 en:{title:'What else is happening?',help:'Check activities during your selected dates without saving this form. An overlapping activity does not necessarily mean the camp is unavailable.',check:'Check dates',busy:'Checking…',dates:'Enter valid start and end dates first.',error:'Unable to check dates. Please try again.',empty:'No activities are recorded for these dates.',stale:'Dates changed. Check again for an updated summary.',calendar:'Open Facilities Calendar (new tab)',review:'Use this summary to coordinate shared spaces and meals with camp staff. This check does not reserve space or guarantee availability.',tentative:'Tentative rental — does not reserve space',rooms:'Reserved cabins',noRooms:'No cabins reserved',camp:'Camp week',event:'Special event',visit:'Church visit',rental:'Camp rental',range:'Checked dates'},
 es:{title:'¿Qué más está programado?',help:'Consulte las actividades durante las fechas seleccionadas sin guardar este formulario. Una actividad coincidente no significa necesariamente que el campamento no esté disponible.',check:'Consultar fechas',busy:'Consultando…',dates:'Ingrese fechas válidas de inicio y fin primero.',error:'No se pudieron consultar las fechas. Intente de nuevo.',empty:'No hay actividades registradas para estas fechas.',stale:'Las fechas cambiaron. Consulte de nuevo para actualizar el resumen.',calendar:'Abrir calendario de instalaciones (otra pestaña)',review:'Use este resumen para coordinar espacios compartidos y comidas con el personal. Esta consulta no reserva espacios ni garantiza disponibilidad.',tentative:'Alquiler tentativo — no reserva espacios',rooms:'Cabañas reservadas',noRooms:'Sin cabañas reservadas',camp:'Semana de campamento',event:'Evento especial',visit:'Visita de iglesia',rental:'Alquiler del campamento',range:'Fechas consultadas'}
};
export function FacilityDateSummary({locale,id='',kind,wholeDays=false}:{locale:'en'|'es';id?:string;kind:'camp'|'event'|'visit'|'rental';wholeDays?:boolean}){
 const t=copy[locale],container=useRef<HTMLDivElement>(null),version=useRef(0),lastDates=useRef('');
 const [dates,setDates]=useState({start:'',end:''}),[checked,setChecked]=useState(''),[items,setItems]=useState<FacilityDateItem[]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  const form=container.current?.closest('form');
  const update=()=>{const start=form?.querySelector<HTMLInputElement>('[name=start]')?.value??'',end=form?.querySelector<HTMLInputElement>('[name=end]')?.value??'';const next=start+' / '+end;if(next===lastDates.current)return;lastDates.current=next;setDates({start,end});version.current++;setBusy(false);setError('');};
  let timer:ReturnType<typeof setTimeout>|undefined;
  // Read after controlled date inputs have updated an automatically adjusted end date.
  const afterInput=()=>{clearTimeout(timer);timer=setTimeout(update,0);};
  lastDates.current='';setItems(null);setChecked('');update();
  form?.addEventListener('input',afterInput);form?.addEventListener('change',afterInput);
  return()=>{clearTimeout(timer);version.current++;form?.removeEventListener('input',afterInput);form?.removeEventListener('change',afterInput);};
 },[id,kind,wholeDays]);
 const key=dates.start+' / '+dates.end,stale=Boolean(checked&&checked!==key),valid=Boolean(dates.start&&(wholeDays?dates.end>=dates.start:dates.end>dates.start));
 return <div ref={container} className="card"><h3>{t.title}</h3><p>{t.help}</p>
  <button type="button" className="secondary" disabled={busy} onClick={async()=>{
   if(!valid){setError(t.dates);return;}const request=++version.current;setBusy(true);setError('');
   try{const result=await checkFacilityDates(dates.start,dates.end,id,kind,wholeDays);if(request!==version.current)return;if(result.error)setError(t.error);else{setItems(result.items??[]);setChecked(key);}}catch{if(request===version.current)setError(t.error);}finally{if(request===version.current)setBusy(false);}
  }}>{busy?t.busy:t.check}</button>{' '}
  {dates.start&&<a href={'/'+locale+'/facilities?month='+dates.start.slice(0,7)} target="_blank" rel="noopener noreferrer">{t.calendar}</a>}
  <div aria-live="polite">{error&&<p role="alert">{error}</p>}{stale&&<p className="notice">{t.stale}</p>}
  {items&&!stale&&<><p><strong>{t.range}:</strong> {checked.replaceAll('T',' ')}</p>{items.length?<ul>{items.map(item=><li key={item.kind+item.id}><strong>{item.name}</strong> · {t[item.kind]}{item.tentative?' · '+t.tentative:''}<br/>{item.start.replace('T',' ')} – {item.end.replace('T',' ')}{!item.tentative&&<details><summary>{item.rooms.length?t.rooms+' ('+item.rooms.length+')':t.noRooms}</summary>{item.rooms.length>0&&<ul>{item.rooms.map((room,i)=><li key={i}>{room}</li>)}</ul>}</details>}</li>)}</ul>:<p>{t.empty}</p>}<p>{t.review}</p></>}
  </div></div>;
}
