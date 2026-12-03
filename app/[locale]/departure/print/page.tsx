import {Fragment} from "react";
import {getDatabase} from "../../../../lib/database";
import {listCampWeeks,campWeekLabel} from "../../../../lib/camp-week";
import {getCampTransport,transportNeedsReview,savedTransportLabel} from "../../../../lib/camp-transport";
import {departureChecklists,loadDepartureChecklist} from "../../../../lib/departure-checklist";
import {departureChecklistCopy} from "../../../../lib/departure-checklist-copy";
import {requireReview,ReviewFrame} from "../../intake/review-frame";
import {PrintButton} from "../../intake/print/print-button";
import {AppForm} from "../../app-form";

export default async function DeparturePrint({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{week?:string;list?:string}>}) {
  const {locale}=await requireReview((await params).locale),t=departureChecklistCopy[locale];
  const query=await searchParams,db=await getDatabase(),weeks=await listCampWeeks(db);
  const week=weeks.find(item=>String(item.id)===query.week)??(query.week?undefined:weeks[0]);
  const transport=week?await getCampTransport(db,week.id):{routes:[],stops:[]};
  const groups=week?departureChecklists(await loadDepartureChecklist(db,week.id),transport.routes.filter(route=>route.active).map(route=>route.vehicle)):[];
  const selection=query.list??"all";
  const selected=groups.filter(group=>selection==="all" || selection==="buses"&&group.kind==="bus" || group.key===selection);
  const date=new Intl.DateTimeFormat(locale==="es"?"es-PA":"en-US",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Panama"});
  const stamp=date.format(new Date());
  const when=(value:Date|string|null)=>value?date.format(new Date(value)):"";
  const label=(group:typeof groups[number])=>group.kind==="own"?t.own:group.kind==="review"?t.review:group.name;
  return <ReviewFrame locale={locale} section="departure/print" title={t.title} week={week?.id} backLink={{href:"/"+locale+"/departure"+(week?"?week="+week.id:""),label:t.back}}>
    <div className="departure-print-controls no-print">
      <p>{t.help}</p>
      <AppForm method="get" action={"/"+locale+"/departure/print"}>
        <div className="grid"><label>{locale==="en"?"Camp week":"Semana de campamento"}<select name="week" defaultValue={week?.id}>{weeks.map(item=><option key={item.id} value={item.id}>{campWeekLabel(item,locale)}</option>)}</select></label>
        <label>{t.choose}<select name="list" defaultValue={selection}><option value="all">{t.all}</option><option value="buses">{t.buses}</option>{groups.map(group=><option key={group.key} value={group.key}>{label(group)} ({group.campers.length})</option>)}</select></label></div>
        <button>{t.view}</button>
      </AppForm>
      {!!selected.length&&<PrintButton label={t.print}/>}
      {!week&&<p role="alert">{weeks.length?t.invalid:t.noWeeks}</p>}
      {week&&!selected.length&&<p role="alert">{t.invalid}</p>}
    </div>
    {week&&selected.map(group=><article key={group.key} className="departure-checklist">
      <h2>Palabra de Vida Panamá · {t.title}</h2>
      <h3>{label(group)}</h3>
      <p>{campWeekLabel(week,locale)}<br/>{t.printed}: {stamp} · {t.count}: {group.campers.length}</p>
      <div className="departure-paper-lines"><span>{t.date}: ____________________</span><span>{t.staff}: ______________________________</span>{group.kind==="bus"&&<span>{t.busTime}: ______________</span>}</div>
      <p className="departure-paper-help">{t.paperHelp}</p>
      {!group.campers.length?<p>{t.none}</p>:<table className="departure-paper-table">
        <colgroup><col style={{width:"26%"}}/><col style={{width:"7%"}}/><col style={{width:"8%"}}/><col style={{width:"22%"}}/><col style={{width:"10%"}}/><col style={{width:"27%"}}/></colgroup>
        <thead><tr><th colSpan={6}>{label(group)} · {week.name} · {t.printed}: {stamp}</th></tr><tr><th scope="col">{t.camper}</th><th scope="col">{t.boarded}</th><th scope="col">{t.handover}</th><th scope="col">{t.recipient}</th><th scope="col">{t.time}</th><th scope="col">{t.notes}</th></tr></thead>
        <tbody>{group.campers.map((camper,index)=>{
          const stop=group.kind==="own"?t.own:savedTransportLabel(camper.details,"departure",locale)||t.noStop;
          const previous=group.campers[index-1];
          const stopStart=index===0 || stop!==(group.kind==="own"?t.own:savedTransportLabel(previous.details,"departure",locale)||t.noStop);
          const changedBus=camper.method==="bus"&&camper.bus?.trim().toLowerCase()!==camper.details.departureVehicle?.trim().toLowerCase();
          const status=camper.method==="bus"?(!camper.departed_at?t.onBoard:camper.handoff_required&&!camper.handoff_at?t.pending:t.complete):camper.method?t.complete:t.waiting;
          return <Fragment key={camper.id}>
            {stopStart&&<tr className="departure-stop"><th colSpan={6} scope="colgroup">{group.kind==="own"?stop:t.stop+": "+stop}</th></tr>}
            <tr><th scope="row">{camper.first_name} {camper.last_name}<small>{status}{camper.method&&<> · {t.recorded}: {when(camper.recorded_at)}</>}</small>
              {(transportNeedsReview(camper.details,"departure",transport.stops)||changedBus)&&<small className="departure-paper-warning">{changedBus?t.differentBus:t.changed}</small>}</th>
              <td className="paper-check">{group.kind==="own"?t.notApplicable:camper.method==="bus"?"✓":"□"}</td>
              <td className="paper-check">{camper.handoff_at||camper.method==="pickup"||camper.method==="home"?"✓":camper.method==="self"?t.notApplicable:"□"}</td>
              <td>{(camper.pickup_name||camper.details.pickup)&&<small>{camper.pickup_name? t.recorded:t.onFile}: {camper.pickup_name||camper.details.pickup}</small>}</td>
              <td><small>{when(camper.handoff_at||(camper.method&&camper.method!=="bus"?camper.recorded_at:null))}</small></td><td></td>
            </tr>
          </Fragment>;
        })}</tbody>
      </table>}
      <div className="departure-paper-lines departure-paper-footer">{group.kind==="bus"&&<span>{t.boardedCount}: ________</span>}<span>{t.handedCount}: ________</span><span>{t.staff}: ______________________________</span></div>
    </article>)}
  </ReviewFrame>;
}
