import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import sharp from 'sharp';
import JSZip from 'jszip';
import {couponPresets,parseCouponLayout,couponText} from '../lib/coupon-layout.ts';
import {couponImage,normalizeCouponImage} from '../lib/scholarship-coupons.ts';

test('coupon layout and raster validation reject unsafe input; payment labels handle zero and any-week differences',async()=>{
 assert.deepEqual(parseCouponLayout(couponPresets.youth,1024,1024),couponPresets.youth);
 assert.throws(()=>parseCouponLayout(couponPresets.youth,500,500));
 assert.throws(()=>parseCouponLayout({...couponPresets.youth,code:{...couponPresets.youth.code,color:'url(https://example.com)'}},1024,1024));
 const input=await sharp({create:{width:1024,height:1024,channels:3,background:'#FFFFFF'}}).png().toBuffer();
 const image=await normalizeCouponImage(input);assert.equal(image.width,1024);
 await assert.rejects(()=>normalizeCouponImage(Buffer.from('<svg width="1024" height="1024"></svg>')));
 await assert.rejects(()=>normalizeCouponImage(awaitSmall()));
 const free=couponText({start:'2027-01-12',end:'2027-01-16',season:null,expires:'2026-12-26',code:'DEMO2345',amount:0},'es');assert.equal(free.amount,'0.00');assert.ok(free.week.includes('2027'));
 const season=couponText({start:null,end:null,season:2027,expires:null,code:'DEMO2345',amount:null},'es');assert.equal(season.week,'CUALQUIER SEMANA 2027');assert.equal(season.amount,'Según la semana');
 const coupon=await couponImage(input,couponPresets.youth,free);assert.equal((await sharp(coupon).metadata()).format,'jpeg');
 // Composite text visibly changes the code area while keeping the unused QR area white.
 const patch=await sharp(await sharp(coupon).extract({left:410,top:541,width:420,height:36}).toBuffer()).stats();assert.ok(patch.channels[0].min<100);
 const blank=await sharp(await sharp(coupon).extract({left:600,top:820,width:100,height:100}).toBuffer()).stats();assert.ok(blank.channels.every(c=>c.min>245));
});
function awaitSmall(){return Buffer.from('not an image');}

test('coupon APIs enforce permissions, retain template versions, preserve issued fees and codes, and keep old packages immutable',async()=>{
 const globals=globalThis as unknown as {couponDb?:PGlite;couponRole?:string|null};
 const db=new PGlite();globals.couponDb=db;globals.couponRole=null;
 const hook=registerHooks({resolve(specifier,context,next){if(specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier))return next(specifier+'.ts',context);return next(specifier,context);},load(url,context,next){if(url.endsWith('/lib/database.ts'))return{format:'module',shortCircuit:true,source:'export async function getDatabase(){return globalThis.couponDb;}'};if(url.endsWith('/lib/session.ts'))return{format:'module',shortCircuit:true,source:'export async function currentRole(){return globalThis.couponRole;}'};return next(url,context);}});
 try{
  for(const f of(await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+f,'utf8'));
  await db.exec(await readFile('db/050-scholarship-coupons.sql','utf8')); // Migration must be repeatable.
  const api=await import('../app/api/scholarship-coupons/route.ts');
  const base='http://localhost/api/scholarship-coupons';
  const post=(body:unknown)=>api.POST(new Request(base,{method:'POST',headers:{origin:'http://localhost','content-type':'application/json'},body:JSON.stringify(body)}));
  const get=(query:string)=>api.GET(new Request(base+'?'+query));
  const image=await sharp({create:{width:1024,height:1024,channels:3,background:'#FFFFFF'}}).png().toBuffer();
  const upload=(family='')=>{const f=new FormData();for(const[k,v]of Object.entries({name:'Fictional youth design',ageGroup:'12–17',actor:'Fictional Reviewer',family,layout:JSON.stringify(couponPresets.youth)}))f.set(k,v);f.set('image',new File([new Uint8Array(image)],'fictional.png',{type:'image/png'}));return api.POST(new Request(base,{method:'POST',headers:{origin:'http://localhost'},body:f}));};
  assert.equal((await upload()).status,403);globals.couponRole='registration';assert.equal((await upload()).status,403);
  globals.couponRole='leadership';const created=await upload();assert.equal(created.status,200);const template=(await created.json()).id;
  const family=(await db.query<{family_id:string}>('SELECT family_id FROM scholarship_coupon_template WHERE id=$1',[template])).rows[0].family_id;
  const week=(await db.query<{id:number}>("INSERT INTO camp_week(name,minimum_age,maximum_age,capacity,fee_cents,starts_on,ends_on) VALUES('Fictional coupon camp',7,11,200,8000,'2027-01-12','2027-01-16') RETURNING id")).rows[0].id;
  assert.equal((await post({operation:'select',week,template,expected:null})).status,200);
  assert.equal((await post({operation:'select',week,template,expected:null})).status,409);
  const batch=randomUUID();await db.query("INSERT INTO scholarship_batch(id,week_id,distributor,distributor_role,issued_by,expires_on,fee_snapshot) VALUES($1,$2,'Fictional church','pastor','Fictional Reviewer','2099-12-26',$3::jsonb)",[batch,week,JSON.stringify([{week,fee:8000}])]);
  await db.query('INSERT INTO scholarship_code(code,batch_id,value_cents) VALUES($1,$3,6500),($2,$3,6500)',['DEMO2345','DEMO2346',batch]);
  globals.couponRole='registration';const generation={operation:'generate',locale:'es',batch,actor:'Fictional Registrar'};
  const response=await post(generation);assert.equal(response.status,200,await response.clone().text());const id=(await response.json()).id;
  assert.equal((await(await post(generation)).json()).id,id);
  const priorOrigins=process.env.PDV_PUBLIC_ORIGINS;
  try {
   process.env.PDV_PUBLIC_ORIGINS='https://camp.example.test';
   const proxyPost=(origin:string)=>api.POST(new Request('http://0.0.0.0:8080/api/scholarship-coupons',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(generation)}));
   const proxied=await proxyPost('https://camp.example.test');assert.equal(proxied.status,200);assert.equal((await proxied.json()).id,id);
   assert.equal((await proxyPost('https://evil.example.test')).status,403);
   assert.equal((await proxyPost('not a URL')).status,403);
   globals.couponRole='guide';assert.equal((await proxyPost('https://camp.example.test')).status,403);globals.couponRole='registration';
  } finally { if(priorOrigins===undefined)delete process.env.PDV_PUBLIC_ORIGINS;else process.env.PDV_PUBLIC_ORIGINS=priorOrigins; }
  const saved=(await db.query<{snapshot:{values:{amount:string}[]};archive:Uint8Array}>('SELECT snapshot,archive FROM scholarship_coupon_package WHERE id=$1',[id])).rows[0];
    const englishResponse=await post({...generation,locale:'en'});assert.equal(englishResponse.status,200);const englishId=(await englishResponse.json()).id;assert.notEqual(englishId,id);
  const englishSnapshot=(await db.query<{snapshot:{locale:string;values:{week:string;expiration:string}[]}}>('SELECT snapshot FROM scholarship_coupon_package WHERE id=$1',[englishId])).rows[0].snapshot;
  assert.equal(englishSnapshot.locale,'en');assert.match(englishSnapshot.values[0].week,/Jan/);assert.match(englishSnapshot.values[0].expiration,/Dec/);
  assert.equal((await post({...generation,locale:'fr'})).status,400);
  assert.equal((await(await post(generation)).json()).id,id);
assert.equal(saved.snapshot.values[0].amount,'15.00');const zip=await JSZip.loadAsync(saved.archive);assert.deepEqual(Object.keys(zip.files).sort(),['DEMO2345.jpg','DEMO2346.jpg']);
  assert.equal((await db.query<{n:number}>('SELECT count(*)::integer n FROM scholarship_code')).rows[0].n,2);assert.equal((await db.query('SELECT code FROM scholarship_code WHERE registration_id IS NOT NULL')).rows.length,0);
  await db.query('UPDATE camp_week SET fee_cents=9900 WHERE id=$1',[week]);assert.equal((await(await post(generation)).json()).id,id);

  await db.query("UPDATE camp_week SET ends_on='2027-01-17' WHERE id=$1",[week]);const changedId=(await(await post(generation)).json()).id;assert.notEqual(changedId,id);
  const oldDownload=await get('package='+id);assert.equal(oldDownload.headers.get('cache-control'),'private, no-store');assert.deepEqual(Buffer.from(await oldDownload.arrayBuffer()),Buffer.from(saved.archive));
  globals.couponRole='leadership';const nextVersion=(await(await upload(family)).json()).id;assert.notEqual(nextVersion,template);assert.equal((await db.query<{version:number}>('SELECT version FROM scholarship_coupon_template WHERE id=$1',[nextVersion])).rows[0].version,2);
  assert.equal((await db.query<{coupon_template_id:string}>('SELECT coupon_template_id FROM camp_week WHERE id=$1',[week])).rows[0].coupon_template_id,template);
  assert.equal((await post({operation:'retire',id:template,active:false})).status,200);assert.equal((await post(generation)).status,400);assert.equal((await get('package='+id)).status,200);
  assert.equal((await post({operation:'retire',id:template,active:true})).status,200);
  await db.query("UPDATE scholarship_batch SET expires_on='2000-01-01' WHERE id=$1",[batch]);assert.equal((await post(generation)).status,400);
  globals.couponRole='guide';assert.equal((await get('image='+template)).status,403);assert.equal((await get('package='+id)).status,403);assert.equal((await post(generation)).status,403);
  globals.couponRole='leadership';assert.equal((await api.POST(new Request(base,{method:'POST',headers:{origin:'https://other.example','content-type':'application/json'},body:JSON.stringify(generation)}))).status,403);
 }finally{hook.deregister();await db.close();delete globals.couponDb;delete globals.couponRole;}
});
