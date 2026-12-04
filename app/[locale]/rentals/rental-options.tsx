'use client';
import type {PriceOptions} from '../../../lib/rental-pricing';
import {rentalPricingCopy} from '../../../lib/rental-pricing-copy';
import {useState} from 'react';
import {defaultRentalServices,rentalServiceKeys,type RentalLodging,type RentalServiceChoices} from '../../../lib/rental-options';
import {rentalOptionsCopy} from '../../../lib/rental-options-copy';
type Room={id:number;name:string;beds:number;active:boolean};
export function RentalOptions({locale,lodging,services,rooms,selected=[],priceOptions}:{locale:'en'|'es';lodging?:RentalLodging|null;services?:RentalServiceChoices|null;rooms?:Room[];selected?:number[];priceOptions?:PriceOptions}){
 const t=rentalOptionsCopy[locale], [overnight,setOvernight]=useState(lodging?lodging.overnight?'yes':'no':''),[male,setMale]=useState(lodging?String(lodging.male):''),[female,setFemale]=useState(lodging?String(lodging.female):'');
 const [choices,setChoices]=useState(services??defaultRentalServices()),[chosen,setChosen]=useState(selected),[groups,setGroups]=useState<Record<string,string>>(lodging?.roomGroups??{});
 const value=overnight?{overnight:overnight==='yes',male:overnight==='no'?0:male===''?null:Number(male),female:overnight==='no'?0:female===''?null:Number(female),roomGroups:overnight==='no'?{}:Object.fromEntries(chosen.filter(id=>groups[id]).map(id=>[id,groups[id]]))}:null;
 const p=rentalPricingCopy[locale];
 const beds=(group:string)=>(rooms??[]).filter(r=>chosen.includes(r.id)&&groups[r.id]===group).reduce((s,r)=>s+r.beds,0);
 return <>
  <fieldset><legend>{t.lodging}</legend><label>{t.overnight} *<select name="overnight" data-rental-field="lodging.overnight" value={overnight} required onChange={e=>{setOvernight(e.target.value);if(e.target.value==='no'){setChosen([]);setGroups({});}}}><option value="">—</option><option value="yes">{t.yes}</option><option value="no">{t.no}</option></select></label>
  <input name="lodging" type="hidden" value={JSON.stringify(value)}/>
  {overnight==='yes'&&<><p>{t.counts}</p><div className="grid"><label>{t.male} *<input data-rental-field="lodging.male" type="number" min={0} max={10000} required value={male} onChange={e=>setMale(e.target.value)}/></label><label>{t.female} *<input data-rental-field="lodging.female" type="number" min={0} max={10000} required value={female} onChange={e=>setFemale(e.target.value)}/></label></div></>}
  </fieldset>
  {rooms&&overnight!=='no'&&<fieldset data-rental-field="rooms"><legend>{t.rooms}</legend><div className="dorms">{rooms.filter(r=>r.active||chosen.includes(r.id)).map(r=><div key={r.id}><label className="check"><input name="room" type="checkbox" value={r.id} checked={chosen.includes(r.id)} onChange={e=>{const checked=e.target.checked;setChosen(ids=>checked?[...ids,r.id]:ids.filter(id=>id!==r.id));if(!checked)setGroups(old=>Object.fromEntries(Object.entries(old).filter(([id])=>id!==String(r.id))));}}/>{r.name} · {t.beds}: {r.beds}</label>{chosen.includes(r.id)&&<label>{t.gender} · {r.name} *<select required data-rental-field={'roomGroup.'+r.id} value={groups[r.id]??''} onChange={e=>setGroups(old=>({...old,[r.id]:e.target.value}))}><option value="">—</option><option value="male">{t.maleGroup}</option><option value="female">{t.femaleGroup}</option></select></label>}</div>)}</div>{overnight==='yes'&&<p>{t.capacity}: {t.maleGroup} {beds('male')} · {t.femaleGroup} {beds('female')}</p>}</fieldset>}
  <fieldset data-rental-field="serviceChoices"><legend>{t.services}</legend><input name="serviceChoices" type="hidden" value={JSON.stringify(choices)}/><div className="grid">{rentalServiceKeys.map(k=><label className="check" key={k}><input type="checkbox" checked={choices[k]} onChange={e=>setChoices(old=>({...old,[k]:e.target.checked}))}/>{t[k]}</label>)}</div><p><strong>{t.cleaningDishwashing}</strong></p>{rooms&&<div className="grid">{choices.privateRoom&&<label>{p.privateGuests}<input name="privateGuests" type="number" min={1} max={4} required defaultValue={priceOptions?.privateGuests||''}/></label>}</div>}<p>{t.serviceHelp}</p>{choices.privateRoom&&<p>{t.privateHelp}</p>}</fieldset>
 </>;
}
