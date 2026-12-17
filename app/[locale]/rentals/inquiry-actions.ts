'use server';
import { publicFormsEnabled } from "../../../lib/access-config";

import {getDatabase} from '../../../lib/database';
import {currentRole} from '../../../lib/session';
import {revalidatePath} from 'next/cache';
import {shareRentalQuote,submitRentalInquiry,type InquiryResult} from '../../../lib/rental-inquiries';
export async function sendRentalInquiry(_:InquiryResult|null,form:FormData):Promise<InquiryResult>{
 if(!publicFormsEnabled())return {status:'closed'};
 try{const db=await getDatabase(),result=await db.transaction(tx=>submitRentalInquiry(tx,form,process.env.PDV_SESSION_SECRET??''));
  if(result.status==='saved')for(const locale of ['en','es'])revalidatePath('/'+locale+'/rentals');return result;
 }catch{return {status:'unavailable'};}
}
export async function publishRentalQuote(_:InquiryResult|null,form:FormData):Promise<InquiryResult>{
 if(await currentRole()!=='leadership')return {status:'denied'};
 try{const db=await getDatabase();return await db.transaction(tx=>shareRentalQuote(tx,String(form.get('id')??''),Number(form.get('revision')),String(form.get('actor')??'').trim()));}catch{return {status:'unavailable'};}
}
