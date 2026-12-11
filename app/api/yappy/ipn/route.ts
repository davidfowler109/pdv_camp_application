import {getDatabase} from '../../../../lib/database';
import {yappyConfig} from '../../../../lib/yappy-provider';
import {processYappyNotification} from '../../../../lib/yappy-payments';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'};
export async function GET(request:Request){
 const config=yappyConfig();if(!config||config.mode==='simulation')return Response.json({success:false},{status:404,headers});
 const url=new URL(request.url),q=url.searchParams;
 if(url.search.length>2048||['orderId','status','domain'].some(k=>q.getAll(k).length!==1)||q.getAll('hash').length+q.getAll('Hash').length!==1)return Response.json({success:false},{status:400,headers});
 try{
  const success=await processYappyNotification(await getDatabase(),config,{orderId:q.get('orderId')||'',status:q.get('status')||'',domain:q.get('domain')||'',hash:q.get('hash')||q.get('Hash')||''});
  return Response.json({success},{status:success?200:403,headers});
 }catch{return Response.json({success:false},{status:503,headers});}
}
