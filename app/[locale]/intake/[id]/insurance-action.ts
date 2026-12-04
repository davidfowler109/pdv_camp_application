'use server';
import {revalidatePath} from 'next/cache';
import {getDatabase} from '../../../../lib/database';
import {currentRole} from '../../../../lib/session';
import {writeCamperInsurance,type InsuranceResult} from '../../../../lib/camper-insurance';
export async function saveCamperInsurance(_:InsuranceResult|null,form:FormData):Promise<InsuranceResult>{
 const role=await currentRole();if(role!=='leadership'&&role!=='registration')return {status:'denied'};
 try{
  const db=await getDatabase(),result=await db.transaction(tx=>writeCamperInsurance(tx,form));
  if(result.status==='saved')revalidatePath('/[locale]/intake/[id]','page');
  return result;
 }catch{return {status:'unavailable'};}
}
