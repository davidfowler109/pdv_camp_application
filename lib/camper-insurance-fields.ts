export type CamperInsurance={governmentId:string;nationality:string};
export const insuranceLimits={governmentId:80,nationality:100} as const;
export function parseCamperInsurance(form:FormData):CamperInsurance|null{
 const result={governmentId:'',nationality:''};
 for(const key of ['governmentId','nationality'] as const){
  const raw=form.get(key);if(typeof raw!=='string')return null;
  const value=raw.trim();if(!value||value.length>insuranceLimits[key]||/\p{Cc}/u.test(value))return null;
  result[key]=value;
 }
 return result;
}
export const camperInsuranceCopy={
 en:{title:'Camper insurance',governmentId:'Government ID or Passport Number',nationality:'Nationality',help:'Required for the camper’s insurance for this camp week. Enter the camper’s own ID or passport number, not the parent’s or guardian’s.',missing:'Insurance details have not been recorded. Add them for this camper’s weekly insurance.',actor:'Staff name',reason:'Reason for adding or correcting these details',save:'Save insurance details',saved:'Insurance details saved.',invalid:'Enter the camper’s ID or passport number, nationality, staff name and reason. Check the field lengths.',stale:'These insurance details changed. Refresh and review the current record before saving again.',denied:'Sign in as Camp Registration or Camp Leadership.',unavailable:'Unable to save. Your entries remain here.'},
 es:{title:'Seguro del campista',governmentId:'Cédula o número de pasaporte',nationality:'Nacionalidad',help:'Datos obligatorios para el seguro del campista durante esta semana. Ingrese la cédula o el pasaporte del campista, no el de su madre, padre o tutor.',missing:'Aún no se han registrado los datos del seguro. Agréguelos para el seguro semanal de este campista.',actor:'Nombre del personal',reason:'Motivo para agregar o corregir estos datos',save:'Guardar datos del seguro',saved:'Datos del seguro guardados.',invalid:'Ingrese la cédula o el pasaporte del campista, nacionalidad, nombre del personal y motivo. Revise la longitud de los campos.',stale:'Los datos del seguro cambiaron. Actualice y revise el registro actual antes de guardar de nuevo.',denied:'Inicie sesión como personal de Inscripciones o Dirección del campamento.',unavailable:'No se pudo guardar. Sus datos siguen aquí.'}
};
