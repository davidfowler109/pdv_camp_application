'use server';
import {getDatabase} from '../../lib/database';
import {currentRole} from '../../lib/session';
import {saveKitchenPlan} from '../../lib/meal-plan';
import {revalidatePath} from 'next/cache';
export async function reviewMeals(_:string|null,form:FormData):Promise<string>{
 if(await currentRole()!=='leadership')return 'closed';
 try{const db=await getDatabase(),result=await db.transaction(tx=>saveKitchenPlan(tx,form));if(result==='saved')for(const l of ['en','es'])revalidatePath('/'+l+'/rentals/meals');return result;}catch{return 'unavailable';}
}
