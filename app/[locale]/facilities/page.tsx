import Link from "../app-link";
import {facilityBookings} from "../../../lib/facility-bookings";
import { getDatabase } from "../../../lib/database";
import { facilitiesCopy } from "../../../lib/facilities-copy";
import { churchVisitsCopy } from "../../../lib/church-visits-copy";
import { panamaDate } from "../../../lib/registration";
import { requireReview, ReviewFrame } from "../intake/review-frame";
import { FacilitiesMonthPicker } from "./month-picker";

type Booking = {
  id:string; kind:"camp"|"event"|"visit"|"rental"; name:string; start:string; end:string; blocked_until:string; rooms:string[];
};
const days = 86400000;
const isoDay = (ms:number) => new Date(ms).toISOString().slice(0,10);
const localTime = (value:string) => value.replace("T"," ");

export default async function Facilities({ params, searchParams }: {
  params:Promise<{locale:string}>;searchParams:Promise<{month?:string;history?:string}>;
}) {
  const { locale, role } = await requireReview((await params).locale);
  const { month:requested, history } = await searchParams;
  const t = facilitiesCopy[locale], today = panamaDate();
  const month = requested && /^20\d\d-(0[1-9]|1[0-2])$/.test(requested) ? requested : today.slice(0,7);
  const showPast = history === "1" || month < today.slice(0,7);
  const historyQuery = showPast ? "&history=1" : "";
  const [year,number] = month.split("-").map(Number);
  const first = Date.UTC(year,number-1,1), next = Date.UTC(year,number,1);
  const gridStart = first - new Date(first).getUTCDay()*days;
  const gridEnd = next + ((7-new Date(next).getUTCDay())%7)*days;
  const db = await getDatabase();
  const formatDay = new Intl.DateTimeFormat(locale,{weekday:"short",timeZone:"UTC"});
  const base = "/"+locale+"/facilities?month=";
  const previousMonth = isoDay(Date.UTC(year,number-2,1)).slice(0,7);
  const nextMonth = isoDay(next).slice(0,7);
  const rows = await facilityBookings(db);
  function intersects(booking:Booking,start:string,end:string) {
    return booking.start < end && booking.blocked_until > start;
  }
  const listed = rows.filter(item => intersects(item,isoDay(first),isoDay(next)));
  const upcoming = rows.find(item => item.start.slice(0,10)>today)?.start.slice(0,7);
  function bookingLabel(item:Booking) {
    const link = item.kind === "camp" ? "/"+locale+"?week="+item.id : role === "leadership"
      ? "/"+locale+(item.kind === "rental" ? "/rentals?rental=" : item.kind === "visit" ? "/church-visits?visit=" : "/events?event=")+item.id : null;
    return link ? <Link href={link}>{item.name}</Link> : item.name;
  }
  return <ReviewFrame locale={locale} section="facilities" title={t.calendar} month={month}>
    <p className="muted">{t.inPanama} {t.campDates}</p>
    <section className="card">
      <div className="actions facilities-controls">
        {(showPast || previousMonth >= today.slice(0,7)) && <Link href={base+previousMonth+historyQuery}>{t.monthBack}</Link>}
        <FacilitiesMonthPicker key={month+historyQuery} locale={locale} month={month} today={today} monthLabel={t.monthLabel} yearLabel={t.yearLabel}
          showPast={showPast} showPastLabel={t.showPastDates} hidePastLabel={t.hidePastDates} />
        <Link href={base+nextMonth+historyQuery}>{t.monthNext}</Link>
        <Link href={base+today.slice(0,7)}>{t.today}</Link>
        {upcoming && upcoming !== month && <Link href={base+upcoming}>{t.upcoming}</Link>}
      </div>
      <div className="roster-scroll">
        <div className="facility-calendar">
          {Array.from({length:7},(_,index) => <strong key={"day-"+index}>{formatDay.format(gridStart+index*days)}</strong>)}
          {Array.from({length:(gridEnd-gridStart)/days},(_,index) => {
            const ms = gridStart+index*days, day = isoDay(ms), after = isoDay(ms+days);
            const bookings = rows.filter(item => intersects(item,day,after));
            return <div className={"facility-day"+(ms<first || ms>=next ? " outside" : "")} key={day} aria-label={day}>
              <time dateTime={day} aria-current={day===today ? "date" : undefined}>{new Date(ms).getUTCDate()}</time>
              {bookings.map(item => <div className={"facility-booking "+item.kind} key={item.kind+item.id}>{bookingLabel(item)}</div>)}
            </div>;
          })}
        </div>
      </div>
    </section>
    <section className="card"><h2>{t.summary}</h2>
      {listed.length ? <ul>{listed.map(item => <li key={item.kind+item.id}>
        <strong>{bookingLabel(item)}</strong> · {item.kind === "rental" ? (locale==='es'?'Alquiler del campamento':'Camp Rental') : item.kind === "camp" ? t.camp : item.kind === "visit" ? churchVisitsCopy[locale].title : t.event} · {localTime(item.start)} – {localTime(item.end)}
        {item.kind !== "camp" && item.end !== item.blocked_until && <> · {t.cleanUntil}: {localTime(item.blocked_until)}</>}
        {item.rooms.length ? <details><summary>{t.roomCount}: {item.rooms.length}</summary><ul>{item.rooms.map((room,index) => <li key={room+"-"+index}>{room}</li>)}</ul></details> : <div>{t.noRooms}</div>}
      </li>)}</ul> : <p>{t.none}</p>}
    </section>
  </ReviewFrame>;
}
