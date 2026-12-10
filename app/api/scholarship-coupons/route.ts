import {currentRole} from '../../../lib/session';
import {getDatabase} from '../../../lib/database';
import {saveCouponTemplate,selectWeekCouponTemplate,generateCouponPackage} from '../../../lib/scholarship-coupons';
export const runtime='nodejs';
export const maxDuration=120;
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'};
const uuid=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export async function GET(request:Request){
 const role=await currentRole();if(role!=='leadership'&&role!=='registration')return new Response(null,{status:403,headers});
 const q=new URL(request.url).searchParams;const id=q.get('image')??q.get('package');if(!uuid(id))return new Response(null,{status:404,headers});
 const db=await getDatabase();
 if(q.has('image')){const r=(await db.query<{image:Uint8Array}>('SELECT image FROM scholarship_coupon_template WHERE id=$1',[id])).rows[0];return r?new Response(new Uint8Array(r.image),{headers:{...headers,'Content-Type':'image/png'}}):new Response(null,{status:404,headers});}
 const r=(await db.query<{archive:Uint8Array;filename:string}>('SELECT archive,filename FROM scholarship_coupon_package WHERE id=$1',[id])).rows[0];
 return r?new Response(new Uint8Array(r.archive),{headers:{...headers,'Content-Type':'application/zip','Content-Disposition':`attachment; filename="${r.filename}"`}}):new Response(null,{status:404,headers});
}
async function boundedBody(request:Request){
 const reader=request.body?.getReader();if(!reader)throw Error('invalid');const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>6_100_000)throw Error('imageError');chunks.push(r.value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 return Buffer.concat(chunks);
}
export async function POST(request:Request){
 const role=await currentRole();if(role!=='leadership'&&role!=='registration')return Response.json({error:'denied'},{status:403,headers});
 const origin=request.headers.get('origin');if(!origin||new URL(origin).host!==new URL(request.url).host)return Response.json({error:'denied'},{status:403,headers});
 try{
  const db=await getDatabase();let id:string|undefined;
  if(request.headers.get('content-type')?.startsWith('multipart/form-data')){
   if(role!=='leadership')return Response.json({error:'denied'},{status:403,headers});
   const form=await new Response(new Uint8Array(await boundedBody(request)),{headers:{'Content-Type':request.headers.get('content-type')!}}).formData();const file=form.get('image');
   if(!(file instanceof File)||!['image/png','image/jpeg'].includes(file.type))throw Error('imageError');
   const family=String(form.get('family')??'');if(family&&!uuid(family))throw Error('invalid');
   if(file.size>6_000_000)throw Error('imageError');const image=new Uint8Array(await file.arrayBuffer());
   id=await db.transaction(tx=>saveCouponTemplate(tx,{name:String(form.get('name')??''),ageGroup:String(form.get('ageGroup')??''),actor:String(form.get('actor')??''),family,layout:JSON.parse(String(form.get('layout'))),image}));
  }else{
   const bytes=await boundedBody(request);if(bytes.byteLength>5000)throw Error('invalid');const body=JSON.parse(bytes.toString());
   if(body.operation==='generate'){
    if(!uuid(body.batch)||body.template&&!uuid(body.template)||!['en','es'].includes(body.locale))throw Error('invalid');
    id=await db.transaction(tx=>generateCouponPackage(tx,body.batch,body.template??'',body.locale,String(body.actor??'')));
   }else{
    if(role!=='leadership')return Response.json({error:'denied'},{status:403,headers});
    if(body.operation==='select'){
     if(!Number.isInteger(body.week)||body.week<1||body.template&&!uuid(body.template)||body.expected&&!uuid(body.expected))throw Error('invalid');
     await db.transaction(tx=>selectWeekCouponTemplate(tx,body.week,body.template||null,body.expected||null));
    }else if(body.operation==='retire'){
     if(!uuid(body.id)||typeof body.active!=='boolean')throw Error('invalid');await db.query('UPDATE scholarship_coupon_template SET active=$2 WHERE id=$1',[body.id,body.active]);
    }else throw Error('invalid');
   }
  }
  return Response.json({id},{headers});
 }catch(error){const raw=error instanceof Error?error.message:'';const key=raw==='image'?'imageError':raw==='size'?'sizeError':raw;const known=['imageError','sizeError','invalid','layout','chooseTemplate','dates','noCodes','fee','textTooLong','conflict'];return Response.json({error:known.includes(key)?key:'unavailable'},{status:key==='conflict'?409:400,headers});}
}
