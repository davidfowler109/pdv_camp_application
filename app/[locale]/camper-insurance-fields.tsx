import {camperInsuranceCopy,insuranceLimits,type CamperInsurance} from '../../lib/camper-insurance-fields';
export function CamperInsuranceFields({locale,values}:{locale:'en'|'es';values?:CamperInsurance}){
 const t=camperInsuranceCopy[locale];
 return <><p>{t.help}</p><div className="grid">{(['governmentId','nationality'] as const).map(key=><label key={key}>{t[key]}<span className="required-mark" aria-hidden="true"> *</span><input name={key} required maxLength={insuranceLimits[key]} defaultValue={values?.[key]??''} autoComplete="off" spellCheck={false}/></label>)}</div></>;
}
