import {randomBytes,randomUUID} from 'node:crypto';
import type {Database} from './database';
import {finance} from './review';
import {createYappyPayment,validNotification,type YappyConfig,type YappyHandoff} from './yappy-provider';
export type YappyStore=Database&{transaction<T>(run:(tx:Database)=>Promise<T>):Promise<T>};
export const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
type Order={id:string;request_id:string;registration_id:string;environment:string;domain:string;amount_cents:number;state:string;ledger_payment_id:string|null;provider_transaction_id:string|null};
async function registration(tx:Database,id:string){
 return(await tx.query<{id:string;intake_channel:string;place_status:string;fee:number|null;pending:boolean}>(`SELECT r.id,r.intake_channel,r.place_status,COALESCE(r.fee_at_registration_cents,w.fee_cents) AS fee,
 (NULLIF(r.details->>'scholarship','') IS NOT NULL AND r.scholarship_reviewed_at IS NULL AND NOT EXISTS(SELECT 1 FROM scholarship_code c WHERE c.registration_id=r.id)) AS pending
 FROM registration r JOIN camp_week w ON w.id=r.week_id WHERE r.id=$1 FOR UPDATE OF r`,[id])).rows[0];
}
async function balance(tx:Database,id:string,config:YappyConfig){
 const r=await registration(tx,id);if(!r||r.intake_channel!=='online')throw Error('notFound');
 const f=await finance(tx,id);
 const testPaid=config.mode==='live'?0:Number((await tx.query<{paid:string}>("SELECT COALESCE(sum(amount_cents),0) AS paid FROM yappy_order WHERE registration_id=$1 AND environment=$2 AND state='executed'",[id,config.mode])).rows[0].paid);
 return{r,due:r.fee===null?null:Math.max(0,r.fee-f.award-f.paid-testPaid)};
}
export async function paymentState(store:YappyStore,id:string,config:YappyConfig){
 return store.transaction(async tx=>{const{r,due}=await balance(tx,id,config);const order=(await tx.query<Order>('SELECT * FROM yappy_order WHERE registration_id=$1 AND environment=$2 ORDER BY created_at DESC,id DESC LIMIT 1',[id,config.mode])).rows[0];return{due,pendingScholarship:r.pending,released:r.place_status==='released',order:order?{id:order.id,state:order.state,amount:order.amount_cents}:null};});
}
export async function startYappyOrder(store:YappyStore,config:YappyConfig,input:{registration:string;request:string;amount:number;phone:string},provider=createYappyPayment){
 if(!uuid(input.registration)||!uuid(input.request)||!Number.isSafeInteger(input.amount)||input.amount<1||input.amount>100000000||config.mode!=='simulation'&&!/^\d{8}$/.test(input.phone))throw Error('invalid');
 const prepared=await store.transaction(async tx=>{
  const{r,due}=await balance(tx,input.registration,config);
  const prior=(await tx.query<Order>('SELECT * FROM yappy_order WHERE request_id=$1',[input.request])).rows[0];
  if(prior){if(prior.registration_id!==input.registration||prior.environment!==config.mode||prior.amount_cents!==input.amount)throw Error('conflict');return{order:prior,created:false};}
  if(r.pending||r.place_status==='released'||due===null||input.amount>due)throw Error('balance');
  if((await tx.query("SELECT id FROM yappy_order WHERE registration_id=$1 AND state IN ('creating','pending','unknown') LIMIT 1",[input.registration])).rows.length)throw Error('pending');
  const attempts=(await tx.query<{n:number}>("SELECT count(*)::integer AS n FROM yappy_order WHERE registration_id=$1 AND created_at>CURRENT_TIMESTAMP-INTERVAL '10 minutes'",[input.registration])).rows[0].n;if(attempts>=5)throw Error('rate');
  const id=randomBytes(8).toString('hex').slice(0,15).toUpperCase();
  const order=(await tx.query<Order>("INSERT INTO yappy_order(id,request_id,registration_id,environment,domain,amount_cents,state) VALUES($1,$2,$3,$4,$5,$6,'creating') RETURNING *",[id,input.request,input.registration,config.mode,config.domain,input.amount])).rows[0];return{order,created:true};
 });
 if(!prepared.created)return{id:prepared.order.id,state:prepared.order.state,handoff:null};
 let handoff:YappyHandoff|null=null;
 try{
  if(config.mode!=='simulation')handoff=await provider(config,{orderId:prepared.order.id,amount:prepared.order.amount_cents,phone:input.phone});
  // Save the provider reference even when its signed notification arrived first.
  // Never overwrite a terminal state or retain the provider's checkout credentials.
  const saved=(await store.query<Order>("UPDATE yappy_order SET provider_transaction_id=$2,state=CASE WHEN state='creating' THEN 'pending' ELSE state END,updated_at=CURRENT_TIMESTAMP WHERE id=$1 RETURNING *",[prepared.order.id,handoff?.transactionId??null])).rows[0];
  return{id:prepared.order.id,state:saved.state,handoff};
 }catch{
  await store.query("UPDATE yappy_order SET state='unknown',updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND state='creating'",[prepared.order.id]);throw Error('providerUnavailable');
 }
}
export async function processYappyNotification(store:YappyStore,config:YappyConfig,input:{orderId:string;status:string;domain:string;hash:string}){
 if(!validNotification(config,input))return false;
 // Read the link before locking so every financial path locks registration before order.
 const link=(await store.query<{registration_id:string}>('SELECT registration_id FROM yappy_order WHERE id=$1',[input.orderId])).rows[0];if(!link)return false;
 return store.transaction(async tx=>{
  const{r,due}=await balance(tx,link.registration_id,config);
  const order=(await tx.query<Order>('SELECT * FROM yappy_order WHERE id=$1 FOR UPDATE',[input.orderId])).rows[0];
  if(!order||order.environment!==config.mode||order.domain!==input.domain)return false;
  if(order.state==='executed'||order.state==='review')return true;
  let state=({E:'executed',R:'rejected',C:'cancelled',X:'expired'} as Record<string,string>)[input.status];let ledger:string|null=null;
  if(input.status==='E'&&config.mode==='live'){
   ledger=randomUUID();if(due===null||order.amount_cents>due||r.pending||r.place_status==='released')state='review';
   await tx.query('INSERT INTO registration_payment(id,registration_id,amount_cents,reference,recorded_by,paid_on) VALUES($1,$2,$3,$4,$5,(CURRENT_TIMESTAMP AT TIME ZONE \'America/Panama\')::date)',[ledger,order.registration_id,order.amount_cents,'YAPPY-'+order.id,state==='review'?'Yappy verified - review required':'Yappy verified']);
  }
  await tx.query('UPDATE yappy_order SET state=$2,ledger_payment_id=$3,updated_at=CURRENT_TIMESTAMP WHERE id=$1',[order.id,state,ledger]);return true;
 });
}
