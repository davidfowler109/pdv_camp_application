import {getDatabase} from '../../../../lib/database';
import {currentRole} from '../../../../lib/session';
import {hasApprovedOrigin} from '../../../../lib/request-origin';
import {yappyConfig,notificationSignature} from '../../../../lib/yappy-provider';
import {processYappyNotification,uuid} from '../../../../lib/yappy-payments';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'};
export async function POST(request:Request){
 const config=yappyConfig(),role=await currentRole();
 if(!config||config.mode!=='simulation'||process.env.PDV_LOCAL_DEMO!=='1'||!['leadership','registration'].includes(role||'')||!hasApprovedOrigin(request))return Response.json({error:'denied'},{status:403,headers});
 try{
  // This endpoint has a tiny fixed body and no uploaded content.
  const reader=request.body?.getReader();if(!reader)throw Error();let length=0;const chunks:Uint8Array[]=[];
  try{while(true){const part=await reader.read();if(part.done)break;length+=part.value.length;if(length>1024)throw Error();chunks.push(part.value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  const b=JSON.parse(Buffer.concat(chunks).toString());if(!uuid(b.registration)||typeof b.order!=='string'||!['E','R','C','X'].includes(b.status))throw Error();
  const db=await getDatabase();const exists=(await db.query('SELECT id FROM yappy_order WHERE id=$1 AND registration_id=$2 AND environment=\'simulation\'',[b.order,b.registration])).rows.length;
  if(!exists)throw Error();
  const success=await processYappyNotification(db,config,{orderId:b.order,status:b.status,domain:config.domain,hash:notificationSignature(config.secret,b.order,b.status,config.domain)});
  return Response.json({success},{status:success?200:400,headers});
 }catch{return Response.json({error:'invalid'},{status:400,headers});}
}
