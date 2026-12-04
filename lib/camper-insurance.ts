import type {Database} from './database.ts';
import {parseCamperInsurance,type CamperInsurance} from './camper-insurance-fields.ts';
export type CamperInsuranceRecord=CamperInsurance&{revision:number};
export type InsuranceResult={status:'saved'|'invalid'|'stale'|'denied'|'unavailable'};
export async function camperInsurance(db:Database,id:string){
 return (await db.query<CamperInsuranceRecord>('SELECT government_id AS "governmentId",nationality,revision FROM camper_insurance WHERE registration_id=$1',[id])).rows[0];
}
// Caller provides a transaction, and the staff action checks the caller's role.
export async function writeCamperInsurance(tx:Database,form:FormData):Promise<InsuranceResult>{
 const text=(key:string)=>typeof form.get(key)==='string'?String(form.get(key)).trim():'';
 const id=text('id'),actor=text('actor'),reason=text('reason'),rawRevision=text('revision'),insurance=parseCamperInsurance(form);
 if(!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)||!actor||actor.length>100||!reason||reason.length>500||!/^\d{1,10}$/.test(rawRevision)||Number(rawRevision)>2147483646||!insurance)return {status:'invalid'};
 if(!(await tx.query('SELECT id FROM registration WHERE id=$1 FOR UPDATE',[id])).rows.length)return {status:'invalid'};
 const current=await camperInsurance(tx,id),revision=Number(rawRevision);
 if((current?.revision??0)!==revision)return {status:'stale'};
 const changed=(['governmentId','nationality'] as const).filter(key=>current?.[key]!==insurance[key]);
 if(!changed.length)return {status:'saved'};
 await tx.query(`INSERT INTO camper_insurance(registration_id,government_id,nationality,recorded_by) VALUES($1,$2,$3,$4)
 ON CONFLICT(registration_id) DO UPDATE SET government_id=excluded.government_id,nationality=excluded.nationality,revision=camper_insurance.revision+1,recorded_by=excluded.recorded_by,recorded_at=CURRENT_TIMESTAMP`,[id,insurance.governmentId,insurance.nationality,actor]);
 await tx.query('INSERT INTO camper_insurance_change(registration_id,revision,recorded_by,reason,fields_changed) VALUES($1,$2,$3,$4,$5::text[])',[id,revision+1,actor,reason,changed]);
 return {status:'saved'};
}
