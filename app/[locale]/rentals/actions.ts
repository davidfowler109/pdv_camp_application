'use server';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {getDatabase} from '../../../lib/database';
import {currentRole} from '../../../lib/session';
import {writeRental,type RentalResult} from '../../../lib/camp-rentals';
export async function saveRental(_:RentalResult|null,form:FormData):Promise<RentalResult>{
 if(await currentRole()!=='leadership')return {status:'denied'};
 if(form.get('operation')==='save')form.set('pricingMode','package');
 let result:RentalResult;
 try{const db=await getDatabase();result=await db.transaction(tx=>writeRental(tx,form));}catch{return {status:'unavailable'};}
 if(result.status==='saved'||result.status==='deleted')for(const locale of ['en','es']){revalidatePath('/'+locale+'/rentals');revalidatePath('/'+locale+'/rentals/meals');revalidatePath('/'+locale+'/facilities');}
 if(result.status==='deleted')redirect('/'+(form.get('locale')==='en'?'en':'es')+'/rentals?status=deleted');
 return result;
}
