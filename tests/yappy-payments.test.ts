import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
import {yappyConfig,notificationSignature,validNotification,createYappyPayment,type YappyConfig} from '../lib/yappy-provider.ts';
const secret=Buffer.from('fictional-hmac-material.version').toString('base64');
const testConfig:YappyConfig={mode:'test',merchantId:'fictional-merchant',secret,domain:'https://camp.example.test'};

test('Yappy is off by default; simulation, UAT and live credentials cannot silently cross environments',()=>{
 assert.equal(yappyConfig({}),null);
 assert.equal(yappyConfig({PDV_YAPPY_MODE:'simulation',PDV_SESSION_SECRET:'x'.repeat(40)}),null);
 assert.equal(yappyConfig({PDV_YAPPY_MODE:'test',PDV_YAPPY_DOMAIN:testConfig.domain,PDV_YAPPY_MERCHANT_ID:'production',PDV_YAPPY_SECRET_KEY:secret}),null);
 assert.equal(yappyConfig({PDV_YAPPY_MODE:'live',PDV_YAPPY_ALLOW_LIVE:'1',PDV_LOCAL_DEMO:'1',PDV_YAPPY_DOMAIN:testConfig.domain,PDV_YAPPY_MERCHANT_ID:'production',PDV_YAPPY_SECRET_KEY:secret}),null);
 assert.equal(yappyConfig({PDV_YAPPY_MODE:'live',PDV_YAPPY_DOMAIN:testConfig.domain,PDV_YAPPY_MERCHANT_ID:'production',PDV_YAPPY_SECRET_KEY:secret}),null);
 assert.equal(yappyConfig({PDV_YAPPY_MODE:'test',PDV_YAPPY_DOMAIN:'http://camp.example.test',PDV_YAPPY_TEST_MERCHANT_ID:'test',PDV_YAPPY_TEST_SECRET_KEY:secret}),null);
 assert.equal(yappyConfig({PDV_YAPPY_MODE:'test',PDV_YAPPY_DOMAIN:testConfig.domain,PDV_YAPPY_TEST_MERCHANT_ID:'test',PDV_YAPPY_TEST_SECRET_KEY:secret})?.mode,'test');
});

test('Yappy signed notifications bind order, terminal status and exact domain',()=>{
 const orderId='ABC123456789012',status='E',domain=testConfig.domain,hash=notificationSignature(secret,orderId,status,domain);
 assert.equal(validNotification(testConfig,{orderId,status,domain,hash}),true);
 for(const changed of [{orderId:'ABC123456789013'},{status:'C'},{domain:'https://evil.example.test'},{hash:'0'.repeat(64)},{hash:'not-a-hash'}])assert.equal(validNotification(testConfig,{orderId,status,domain,hash,...changed}),false);
});

test('transaction ID migration preserves earlier orders and can run again',async()=>{
 const db=new PGlite();
 try{
  await db.exec('CREATE TABLE registration(id uuid PRIMARY KEY); CREATE TABLE registration_payment(id uuid PRIMARY KEY);');
  await db.exec(await readFile('db/051-yappy-payments.sql','utf8'));
  const id=randomUUID();await db.query('INSERT INTO registration(id) VALUES($1)',[id]);
  await db.query("INSERT INTO yappy_order(id,request_id,registration_id,environment,domain,amount_cents,state) VALUES('ABC123456789012',$1,$2,'simulation','http://localhost',1500,'executed')",[randomUUID(),id]);
  for(let i=0;i<2;i++)await db.exec(await readFile('db/052-yappy-transaction-id.sql','utf8'));
  const row=(await db.query<{provider_transaction_id:string|null;state:string;amount_cents:number}>('SELECT * FROM yappy_order')).rows[0];
  assert.equal(row.provider_transaction_id,null);assert.equal(row.state,'executed');assert.equal(row.amount_cents,1500);
 }finally{await db.close();}
});

test('Yappy adapter uses fixed UAT hosts and server-stored amounts; failures do not expose provider content',async()=>{
 const calls:{url:string;body:Record<string,unknown>;headers:Record<string,string>}[]=[];
 const transport:typeof fetch=async(url,options)=>{
  calls.push({url:String(url),body:JSON.parse(String(options?.body)),headers:options?.headers as Record<string,string>});assert.equal(options?.redirect,'error');
  return Response.json(calls.length===1?{body:{token:'FICTIONAL-AUTH',epochTime:1800000000}}:{body:{transactionId:'FICTIONAL-TX',token:'FICTIONAL-SESSION',documentName:'FICTIONAL-DOC'}});
 };
 assert.equal((await createYappyPayment(testConfig,{orderId:'ABC123456789012',amount:1500,phone:'60000000'},transport)).transactionId,'FICTIONAL-TX');
 assert.deepEqual(calls.map(c=>c.url),['https://api-comecom-uat.yappycloud.com/payments/validate/merchant','https://api-comecom-uat.yappycloud.com/payments/payment-wc']);
 assert.equal(calls[1].body.total,'15.00');assert.equal(calls[1].body.ipnUrl,testConfig.domain+'/api/yappy/ipn');assert.equal(calls[1].headers.Authorization,'FICTIONAL-AUTH');assert.ok(!JSON.stringify(calls).includes(secret));
 await assert.rejects(()=>createYappyPayment(testConfig,{orderId:'ABC123456789012',amount:-1,phone:'60000000'},transport),/invalid/);
 await assert.rejects(()=>createYappyPayment(testConfig,{orderId:'ABC123456789012',amount:1500,phone:'60000000'},async()=>Response.json({private:secret},{status:500})),/^Error: providerUnavailable$/);
 await assert.rejects(()=>createYappyPayment(testConfig,{orderId:'ABC123456789012',amount:1500,phone:'60000000'},async()=>Response.json({status:{code:'error'}})),/providerUnavailable/);
});

test('payment APIs and database safely rehearse partial, rejected, expired, duplicate and delayed payments',async()=>{
 const db=new PGlite();const global=globalThis as unknown as {yappyDb?:PGlite;yappyRole?:string|null};global.yappyDb=db;global.yappyRole='leadership';
 const keys=['PDV_YAPPY_MODE','PDV_LOCAL_DEMO','PDV_SESSION_SECRET','PDV_PUBLIC_ORIGINS','PDV_YAPPY_DOMAIN','PDV_YAPPY_TEST_MERCHANT_ID','PDV_YAPPY_TEST_SECRET_KEY'];const previous=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 Object.assign(process.env,{PDV_YAPPY_MODE:'simulation',PDV_LOCAL_DEMO:'1',PDV_SESSION_SECRET:'fictional-session-secret-'.repeat(3)});delete process.env.PDV_PUBLIC_ORIGINS;
 const hook=registerHooks({resolve(s,c,next){return next(s.startsWith('.')&&!/\.[a-z]+$/i.test(s)?s+'.ts':s,c);},load(url,c,next){if(url.endsWith('/lib/database.ts'))return{format:'module',shortCircuit:true,source:'export async function getDatabase(){return globalThis.yappyDb;}'};if(url.endsWith('/lib/session.ts'))return{format:'module',shortCircuit:true,source:'export async function currentRole(){return globalThis.yappyRole;}'};return next(url,c);}});
 try{
  for(const f of(await readdir('db')).filter(f=>/^\d{3}-.+\.sql$/.test(f)).sort())await db.exec(await readFile('db/'+f,'utf8'));
  await db.exec(await readFile('db/051-yappy-payments.sql','utf8'));
  const service=await import('../lib/yappy-payments.ts'),api=await import('../app/api/yappy/route.ts'),sim=await import('../app/api/yappy/simulate/route.ts'),ipn=await import('../app/api/yappy/ipn/route.ts');
  const week=(await db.query<{id:number}>("INSERT INTO camp_week(name,minimum_age,maximum_age,capacity,fee_cents) VALUES('Fictional Yappy week',7,11,200,8000) RETURNING id")).rows[0].id;
  async function camper(){const id=randomUUID();await db.query("INSERT INTO registration(id,week_id,first_name,last_name,date_of_birth,gender_group,intake_channel,participation,notice_version,authorized_on,signer_role,signer_name,details,fee_at_registration_cents) VALUES($1,$2,'Fictional','Camper','2017-01-01','female','online','granted','pilot-3','2026-12-01','guardian','Fictional Guardian','{}',8000)",[id,week]);return id;}
  const id=await camper(),config=yappyConfig()!;
  const post=(body:unknown,origin='http://localhost:3000')=>api.POST(new Request('http://127.0.0.1:3000/api/yappy',{method:'POST',headers:{origin,host:'localhost:3000','content-type':'application/json'},body:JSON.stringify(body)}));
  const status=()=>api.GET(new Request('http://localhost/api/yappy?registration='+id));
  const simulate=(order:string,outcome:string,registration=id)=>sim.POST(new Request('http://127.0.0.1:3000/api/yappy/simulate',{method:'POST',headers:{origin:'http://localhost:3000',host:'localhost:3000','content-type':'application/json'},body:JSON.stringify({registration,order,status:outcome})}));
  const body={registration:id,request:randomUUID(),amount:'50.00',phone:''};
  assert.equal((await post(body,'https://evil.example.test')).status,403);global.yappyRole='kitchen';assert.equal((await post(body)).status,403);assert.equal((await status()).status,403);global.yappyRole='leadership';
  assert.equal((await post({...body,amount:'80.01'})).status,400);assert.equal((await post({...body,amount:'-1'})).status,400);
  const started=await post(body);assert.equal(started.status,200);const order=(await started.json()).id;assert.match(order,/^[A-Z0-9]{15}$/);
  assert.equal((await db.query<{provider_transaction_id:string|null}>('SELECT provider_transaction_id FROM yappy_order WHERE id=$1',[order])).rows[0].provider_transaction_id,null);
  assert.equal((await(await post(body)).json()).id,order);assert.equal((await post({...body,amount:'40.00'})).status,409);
  assert.equal((await post({...body,request:randomUUID()})).status,409);
  assert.equal((await ipn.GET(new Request('http://localhost/api/yappy/ipn'))).status,404);
  assert.equal((await simulate(order,'E',randomUUID())).status,400);assert.equal((await simulate(order,'E')).status,200);assert.equal((await simulate(order,'E')).status,200);
  assert.equal((await(await status()).json()).due,3000);assert.equal((await db.query('SELECT * FROM registration_payment')).rows.length,0);
  for(const outcome of ['X','C','R']){const p=await post({...body,request:randomUUID(),amount:'30.00'});assert.equal(p.status,200);assert.equal((await simulate((await p.json()).id,outcome)).status,200);assert.equal((await(await status()).json()).due,3000);}
  const last=(await(await post({...body,request:randomUUID(),amount:'30.00'})).json()).id;await simulate(last,'E');assert.equal((await(await status()).json()).due,0);
  assert.equal((await db.query('SELECT * FROM registration_payment')).rows.length,0);
  const pendingId=await camper();await db.query("UPDATE registration SET details='{\"scholarship\":\"DEMO2345\"}' WHERE id=$1",[pendingId]);assert.equal((await post({...body,registration:pendingId,request:randomUUID()})).status,400);
  const paper=await camper();await db.query("UPDATE registration SET intake_channel='paper' WHERE id=$1",[paper]);assert.equal((await post({...body,registration:paper,request:randomUUID()})).status,400);
  const released=await camper();await db.query("UPDATE registration SET place_status='released' WHERE id=$1",[released]);assert.equal((await post({...body,registration:released,request:randomUUID()})).status,400);
  const rateId=await camper();for(let i=0;i<5;i++){const p=(await(await post({...body,registration:rateId,request:randomUUID(),amount:'1.00'})).json()).id;assert.equal((await simulate(p,'C',rateId)).status,200);}assert.equal((await post({...body,registration:rateId,request:randomUUID()})).status,429);
  const liveId=await camper(),live={...testConfig,mode:'live' as const};let calls=0;
  const provider=async()=>{calls++;return{transactionId:'FICTIONAL-PROVIDER-TX-'+calls,token:'CHECKOUT-TOKEN-NOT-STORED',documentName:'CHECKOUT-DOC-NOT-STORED'};};
  const liveRequest={registration:liveId,request:randomUUID(),amount:4000,phone:'60000000'};
  const liveOrder=await service.startYappyOrder(db,live,liveRequest,provider);
  assert.equal(calls,1);assert.equal((await db.query('SELECT * FROM registration_payment')).rows.length,0);
  assert.equal((await db.query<{provider_transaction_id:string|null}>('SELECT provider_transaction_id FROM yappy_order WHERE id=$1',[liveOrder.id])).rows[0].provider_transaction_id,'FICTIONAL-PROVIDER-TX-1');
  assert.equal((await service.startYappyOrder(db,live,liveRequest,provider)).id,liveOrder.id);assert.equal(calls,1);
  const notification={orderId:liveOrder.id,status:'E',domain:live.domain,hash:notificationSignature(secret,liveOrder.id,'E',live.domain)};
  assert.equal(await service.processYappyNotification(db,live,{...notification,hash:'0'.repeat(64)}),false);
  assert.equal(await service.processYappyNotification(db,{...live,mode:'test'},notification),false);
  await Promise.all([1,2,3].map(()=>service.processYappyNotification(db,live,notification)));
  assert.equal((await db.query('SELECT * FROM registration_payment')).rows.length,1);
  const reconciled=(await db.query<{provider_transaction_id:string|null;reference:string}>('SELECT o.provider_transaction_id,p.reference FROM yappy_order o JOIN registration_payment p ON p.id=o.ledger_payment_id WHERE o.registration_id=$1',[liveId])).rows[0];
  assert.equal(reconciled.provider_transaction_id,'FICTIONAL-PROVIDER-TX-1');assert.equal(reconciled.reference,'YAPPY-'+liveOrder.id);
  await service.processYappyNotification(db,live,{...notification,status:'C',hash:notificationSignature(secret,liveOrder.id,'C',live.domain)});
  assert.equal((await service.paymentState(db,liveId,live)).order?.state,'executed');
  const late=await service.startYappyOrder(db,live,{registration:liveId,request:randomUUID(),amount:4000,phone:'60000000'},provider);
  await db.query("INSERT INTO registration_payment(id,registration_id,amount_cents,reference,recorded_by) VALUES($1,$2,6000,'FICTIONAL-MANUAL','Fictional staff')",[randomUUID(),liveId]);
  await service.processYappyNotification(db,live,{...notification,orderId:late.id,hash:notificationSignature(secret,late.id,'E',live.domain)});
  assert.equal((await service.paymentState(db,liveId,live)).order?.state,'review');
  assert.equal((await db.query<{provider_transaction_id:string|null}>('SELECT provider_transaction_id FROM yappy_order WHERE id=$1',[late.id])).rows[0].provider_transaction_id,'FICTIONAL-PROVIDER-TX-2');
  assert.equal((await db.query<{n:number}>("SELECT sum(amount_cents)::int AS n FROM registration_payment WHERE registration_id=$1",[liveId])).rows[0].n,14000);
  const failure=await camper(),request=randomUUID();
  await assert.rejects(()=>service.startYappyOrder(db,testConfig,{registration:failure,request,amount:1000,phone:'60000000'},async()=>{throw Error(secret);}),/^Error: providerUnavailable$/);
  assert.equal((await service.startYappyOrder(db,testConfig,{registration:failure,request,amount:1000,phone:'60000000'},provider)).state,'unknown');
  await assert.rejects(()=>service.startYappyOrder(db,testConfig,{registration:failure,request:randomUUID(),amount:1000,phone:'60000000'},provider),/pending/);
  const testId=await camper(),testOrder=await service.startYappyOrder(db,testConfig,{registration:testId,request:randomUUID(),amount:1500,phone:'60000000'},provider);
  const testTransaction=(await db.query<{provider_transaction_id:string|null}>('SELECT provider_transaction_id FROM yappy_order WHERE id=$1',[testOrder.id])).rows[0].provider_transaction_id;
  await service.processYappyNotification(db,testConfig,{orderId:testOrder.id,status:'C',domain:testConfig.domain,hash:notificationSignature(secret,testOrder.id,'C',testConfig.domain)});
  assert.equal((await db.query<{provider_transaction_id:string|null}>('SELECT provider_transaction_id FROM yappy_order WHERE id=$1',[testOrder.id])).rows[0].provider_transaction_id,testTransaction);
  const earlyId=await camper();
  const early=await service.startYappyOrder(db,testConfig,{registration:earlyId,request:randomUUID(),amount:1000,phone:'60000000'},async(_config,input)=>{
   await service.processYappyNotification(db,testConfig,{orderId:input.orderId,status:'E',domain:testConfig.domain,hash:notificationSignature(secret,input.orderId,'E',testConfig.domain)});
   return{transactionId:'FICTIONAL-EARLY-TX',token:'CHECKOUT-TOKEN-NOT-STORED',documentName:'CHECKOUT-DOC-NOT-STORED'};
  });
  assert.equal(early.state,'executed');assert.equal((await db.query<{provider_transaction_id:string|null}>('SELECT provider_transaction_id FROM yappy_order WHERE id=$1',[early.id])).rows[0].provider_transaction_id,'FICTIONAL-EARLY-TX');
  Object.assign(process.env,{PDV_YAPPY_MODE:'test',PDV_YAPPY_DOMAIN:testConfig.domain,PDV_YAPPY_TEST_MERCHANT_ID:testConfig.merchantId,PDV_YAPPY_TEST_SECRET_KEY:secret});
  const params=new URLSearchParams({orderId:testOrder.id,status:'E',domain:testConfig.domain,hash:notificationSignature(secret,testOrder.id,'E',testConfig.domain)});
  assert.equal((await ipn.GET(new Request('http://localhost/api/yappy/ipn?'+params))).status,200);
  assert.equal((await ipn.GET(new Request('http://localhost/api/yappy/ipn?'+params+'&status=C'))).status,400);
  assert.equal((await sim.POST(new Request('http://localhost/api/yappy/simulate',{method:'POST',headers:{origin:'http://localhost'},body:'{}'}))).status,403);
  assert.equal((await db.query('SELECT * FROM registration_payment WHERE registration_id=$1',[testId])).rows.length,0);
  const stored=(await db.query<{provider_transaction_id:string|null;state:string;amount_cents:number}>('SELECT * FROM yappy_order')).rows;assert.ok(!JSON.stringify(stored).includes(secret));assert.ok(!JSON.stringify(stored).includes('60000000'));
  assert.ok(!JSON.stringify(stored).includes('CHECKOUT-TOKEN-NOT-STORED'));assert.ok(!JSON.stringify(stored).includes('CHECKOUT-DOC-NOT-STORED'));
  process.env.PDV_YAPPY_MODE='off';assert.equal((await post(body)).status,403);assert.equal((await ipn.GET(new Request('http://localhost/api/yappy/ipn?'+params))).status,404);
 }finally{hook.deregister();await db.close();delete global.yappyDb;delete global.yappyRole;for(const k of keys){if(previous[k]===undefined)delete process.env[k];else process.env[k]=previous[k];}}
});
