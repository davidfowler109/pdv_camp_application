import {createHmac,timingSafeEqual} from 'node:crypto';
import type {YappyEnvironment,YappyHandoff} from './yappy-types';
export type {YappyEnvironment,YappyHandoff} from './yappy-types';
export type YappyConfig={mode:YappyEnvironment;domain:string;merchantId:string;secret:string};



export function yappyConfig(env:Readonly<Record<string,string|undefined>>=process.env):YappyConfig|null{
 const mode=env.PDV_YAPPY_MODE;
 if(mode==='simulation'){
  if(env.PDV_LOCAL_DEMO!=='1'||!env.PDV_SESSION_SECRET||env.PDV_SESSION_SECRET.length<32)return null;
  return{mode,domain:'http://localhost',merchantId:'SIMULATION',secret:Buffer.from(createHmac('sha256',env.PDV_SESSION_SECRET).update('pdv-yappy-simulation-v1').digest('hex')+'.simulation').toString('base64')};
 }
 if(mode!=='test'&&mode!=='live')return null;
 if(mode==='live'&&(env.PDV_YAPPY_ALLOW_LIVE!=='1'||env.PDV_LOCAL_DEMO==='1'))return null;
 const domain=env.PDV_YAPPY_DOMAIN||'';
 try{const u=new URL(domain);if(u.protocol!=='https:'||u.origin!==domain)return null;}catch{return null;}
 const merchantId=mode==='test'?env.PDV_YAPPY_TEST_MERCHANT_ID:env.PDV_YAPPY_MERCHANT_ID;
 const secret=mode==='test'?env.PDV_YAPPY_TEST_SECRET_KEY:env.PDV_YAPPY_SECRET_KEY;
 if(!merchantId||!secret||!secretMaterial(secret))return null;
 return{mode,domain,merchantId,secret};
}
function secretMaterial(encoded:string){
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return null;
 const decoded=Buffer.from(encoded,'base64').toString('utf8'),key=decoded.split('.')[0];
 return key&&decoded.includes('.')&&!decoded.includes('\uFFFD')?key:null;
}
export function notificationSignature(secret:string,order:string,status:string,domain:string){
 const key=secretMaterial(secret);if(!key)throw Error('configuration');
 return createHmac('sha256',key).update(order+status+domain).digest('hex');
}
export function validNotification(config:YappyConfig,input:{orderId:string;status:string;domain:string;hash:string}){
 if(!/^[A-Z0-9]{15}$/.test(input.orderId)||!['E','R','C','X'].includes(input.status)||input.domain!==config.domain||!/^[0-9a-f]{64}$/.test(input.hash))return false;
 const expected=notificationSignature(config.secret,input.orderId,input.status,input.domain);
 return timingSafeEqual(Buffer.from(expected),Buffer.from(input.hash));
}
export async function createYappyPayment(config:YappyConfig,input:{orderId:string;amount:number;phone:string},transport:typeof fetch=fetch):Promise<YappyHandoff>{
 if(config.mode==='simulation')throw Error('configuration');
 if(!/^[A-Z0-9]{15}$/.test(input.orderId)||!Number.isSafeInteger(input.amount)||input.amount<1||input.amount>100000000||!/^\d{8}$/.test(input.phone))throw Error('invalid');
 const host=config.mode==='test'?'https://api-comecom-uat.yappycloud.com':'https://apipagosbg.bgeneral.cloud';
 async function post(path:string,body:unknown,token?:string){
  try{
   const r=await transport(host+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(12000),redirect:'error',cache:'no-store'});
   if(!r.ok)throw Error();const text=await r.text();if(text.length>32768)throw Error();return JSON.parse(text);
  }catch{throw Error('providerUnavailable');}
 }
 const authorization=await post('/payments/validate/merchant',{merchantId:config.merchantId,urlDomain:config.domain});
 const token=authorization?.body?.token,epoch=authorization?.body?.epochTime;
 if(typeof token!=='string'||!token||token.length>4096||!Number.isSafeInteger(epoch)||epoch<1)throw Error('providerUnavailable');
 const amount=(input.amount/100).toFixed(2);
 const result=await post('/payments/payment-wc',{merchantId:config.merchantId,orderId:input.orderId,domain:config.domain,paymentDate:epoch,aliasYappy:input.phone,ipnUrl:config.domain+'/api/yappy/ipn',discount:'0.00',taxes:'0.00',subtotal:amount,total:amount},token);
 const body=result?.body;
 if(!body||!['transactionId','token','documentName'].every(k=>typeof body[k]==='string'&&body[k].length>0&&body[k].length<=4096))throw Error('providerUnavailable');
 return{transactionId:body.transactionId,token:body.token,documentName:body.documentName};
}
