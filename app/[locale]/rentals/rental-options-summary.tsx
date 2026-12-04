import {rentalServiceKeys,type RentalLodging,type RentalServiceChoices} from '../../../lib/rental-options';
import {rentalOptionsCopy} from '../../../lib/rental-options-copy';
export function RentalOptionsSummary({locale,lodging,services,rooms=[]}:{locale:'en'|'es';lodging?:RentalLodging|null;services?:RentalServiceChoices|null;rooms?:{id:number;name:string}[]}){
 const t=rentalOptionsCopy[locale];
 return <section><h3>{t.lodging}</h3>{lodging?lodging.overnight?<><p>{t.male}: {lodging.male} · {t.female}: {lodging.female}</p>{rooms.length>0&&<ul>{rooms.map(r=><li key={r.id}>{r.name} · {lodging.roomGroups[r.id]==='male'?t.maleGroup:lodging.roomGroups[r.id]==='female'?t.femaleGroup:t.unrecorded}</li>)}</ul>}</>:<p>{t.day}</p>:<p>{t.unrecorded}</p>}
  <h3>{t.services}</h3>{services?<><ul>{rentalServiceKeys.filter(k=>services[k]).map(k=><li key={k}>{t[k]}</li>)}<li><strong>{t.cleaningDishwashing}</strong></li></ul></>:<p>{t.unrecorded}</p>}
 </section>;
}
