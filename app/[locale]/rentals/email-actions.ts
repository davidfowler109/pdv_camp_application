'use server';
import {currentRole} from '../../../lib/session';
import {getDatabase} from '../../../lib/database';
import {writeRentalEmailSettings,type RentalEmailSettings} from '../../../lib/rental-email';
import {revalidatePath} from 'next/cache';
export type EmailSettingsResult={status:'saved'|'invalid'|'stale'|'denied'|'unavailable';settings?:RentalEmailSettings};
export async function saveEmailSettings(_:EmailSettingsResult|null,form:FormData):Promise<EmailSettingsResult>{
 if(await currentRole()!=='leadership')return {status:'denied'};
 try{const result=await(await getDatabase()).transaction(tx=>writeRentalEmailSettings(tx,form));if(result.status==='saved')for(const l of ['en','es'])revalidatePath('/'+l+'/rentals');return result;}catch{return {status:'unavailable'};}
}
