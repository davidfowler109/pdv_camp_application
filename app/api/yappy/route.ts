import {getDatabase} from '../../../lib/database';
import {currentRole} from '../../../lib/session';
import {hasApprovedOrigin} from '../../../lib/request-origin';
import {yappyConfig} from '../../../lib/yappy-provider';
import {paymentState,startYappyOrder,uuid} from '../../../lib/yappy-payments';
import {moneyCents} from '../../../lib/review';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'};
async function access(){const config=yappyConfig();if(!config)return null;if(config.mode!=='live'){const role=await currentRole();if(role!=='leadership'&&role!=='registration')return null;}return config;}
export async function GET(request:Request){
 const config=await access();if(!config)return Response.json({error:'disabled'},{status:403,headers});
 const id=new URL(request.url).searchParams.get('registration');if(!uuid(id))return Response.json({error:'invalid'},{status:400,headers});
 try{return Response.json(await paymentState(await getDatabase(),id,config),{headers});}catch(error){const missing=error instanceof Error&&error.message==='notFound';return Response.json({error:missing?'notFound':'unavailable'},{status:missing?404:503,headers});}
}
export async function POST(request:Request){
 const config=await access();if(!config)return Response.json({error:'disabled'},{status:403,headers});
 if(!hasApprovedOrigin(request))return Response.json({error:'denied'},{status:403,headers});
 try{
  const reader=request.body?.getReader();if(!reader)throw Error('invalid');let size=0;const chunks:Uint8Array[]=[];
  try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>2048)throw Error('invalid');chunks.push(part.value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));const amount=typeof body.amount==='string'?moneyCents(body.amount):null;
  if(amount===null||!uuid(body.registration)||!uuid(body.request)||typeof body.phone!=='string')throw Error('invalid');
  const result=await startYappyOrder(await getDatabase(),config,{registration:body.registration,request:body.request,amount,phone:body.phone});
  return Response.json(result,{headers});
 }catch(error){const key=error instanceof Error?error.message:'';const allowed=['invalid','notFound','balance','pending','rate','conflict','providerUnavailable'];return Response.json({error:allowed.includes(key)?key:'unavailable'},{status:key==='rate'?429:key==='conflict'||key==='pending'?409:400,headers});}
}
