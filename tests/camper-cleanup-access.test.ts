import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('cleanup requires individual leadership, exact origin, bounded input and server-derived actor/date',async()=>{
 const state=globalThis as unknown as {cleanupRole:string|null;cleanupIdentity:unknown;cleanupCalls:number;cleanupArgs:unknown[];cleanupDatabase?:PGlite};
 state.cleanupRole=null;state.cleanupIdentity=null;state.cleanupCalls=0;state.cleanupArgs=[];
 const saved={...process.env};
 const hook=registerHooks({
  resolve(s,c,next){if(s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return next(s+(existsSync(new URL(s+'.tsx',c.parentURL))?'.tsx':'.ts'),c);return next(s,c);},
  load(url,c,next){
   if(url.endsWith('/lib/session.ts'))return {format:'module',shortCircuit:true,source:'export async function currentRole(){return globalThis.cleanupRole} export async function currentIdentity(){return globalThis.cleanupIdentity}'};
   if(url.endsWith('/lib/database.ts'))return {format:'module',shortCircuit:true,source:'export async function getDatabase(){globalThis.cleanupCalls++;return globalThis.cleanupDatabase??{query:async()=>({rows:[]})}}'};
   if(url.endsWith('/lib/registration.ts'))return {format:'module',shortCircuit:true,source:'export function panamaDate(){return "2026-12-21"}'};
   if(url.endsWith('/lib/camper-cleanup.ts'))return {format:'module',shortCircuit:true,source:'export async function prepareCamperCleanup(...args){globalThis.cleanupArgs=args;return {id:"fictional-proposal"}} export async function approveCamperCleanup(){return {status:"completed"}} export async function placeCamperHold(){return {id:"fictional-hold"}} export async function releaseCamperHold(){return {id:"fictional-hold"}}'};
   return next(url,c);
  }
 });
 try{
  process.env.PDV_TRUST_APP_SERVICE_AUTH='1';process.env.PDV_LOCAL_DEMO='1';process.env.PDV_PUBLIC_ORIGINS='https://camp.example.test';
  const {GET,POST}=await import('../app/api/camper-cleanup/route.ts');
  const req=(body:unknown,origin='https://camp.example.test')=>new Request('https://camp.example.test/api/camper-cleanup',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
  for(const role of [null,'registration','guide','health','kitchen','leadership']){state.cleanupRole=role;assert.equal((await POST(req({op:'prepare'}))).status,403);assert.equal((await GET(new Request('https://camp.example.test/api/camper-cleanup?week=1'))).status,403);}
  assert.equal(state.cleanupCalls,0);
  state.cleanupRole='leadership';state.cleanupIdentity={kind:'staff',tenantId:'fictional-tenant',objectId:'fictional-leader',displayName:'Fictional leader',role:'leadership'};
  assert.equal((await POST(req({op:'prepare'},'https://attacker.example'))).status,403);
  assert.equal((await POST(req({op:'hold',reason:'x'.repeat(9000)}))).status,413);
  assert.equal((await POST(new Request('https://camp.example.test/api/camper-cleanup',{method:'POST',headers:{origin:'https://camp.example.test'},body:'{invalid'}))).status,400);
  assert.equal(state.cleanupCalls,0);
  assert.equal((await POST(req({op:'prepare',week:1,asOf:'2026-12-20',today:'2099-01-01',actor:{displayName:'FORGED'}}))).status,200);
  assert.equal(state.cleanupArgs[3],'2026-12-21');assert.deepEqual(state.cleanupArgs[4],state.cleanupIdentity);
  const read=await GET(new Request('https://camp.example.test/api/camper-cleanup?week=1'));
  assert.match(read.headers.get('cache-control')!,/no-store/);assert.deepEqual(await read.json(),{archives:[],holds:[],files:[],batches:[],statistics:[]});
  state.cleanupIdentity=null;process.env.PDV_TRUST_APP_SERVICE_AUTH='0';
  assert.equal((await POST(req({op:'prepare',week:1,asOf:'2026-12-20'}))).status,200);
  assert.equal((state.cleanupArgs[4] as {kind:string}).kind,'demo');
  process.env.PDV_PRODUCTION_ACCESS='1';assert.equal((await POST(req({op:'prepare'}))).status,403);
  const db=new PGlite();state.cleanupDatabase=db;
  try{
   for(const file of (await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
   state.cleanupIdentity={kind:'staff',tenantId:'fictional',objectId:'fictional',displayName:'Fictional leader',role:'leadership'};
   await db.exec("INSERT INTO camper_retention_statistics(season,week_id,age_band,registrations,confirmed,attended,departures,bus_arrivals,bus_departures) VALUES(2024,0,'all',10,9,10,0,1,0),(2024,1,'all',4,4,4,0,1,0),(2024,2,'all',6,5,6,0,0,0),(2024,0,'7-11',4,4,4,0,1,0),(2024,0,'12-17',6,5,6,0,0,0),(2023,0,'all',2,2,2,0,0,0)");
   const stats=await (await GET(new Request('https://camp.example.test/api/camper-cleanup?week=1'))).json();
   assert.equal(stats.statistics.length,1);assert.equal(stats.statistics[0].registrations,10);assert.equal(stats.statistics[0].confirmed,null);assert.equal(stats.statistics[0].bus_arrivals,null);assert.equal(stats.statistics[0].attended,10);assert.equal(stats.statistics[0].departures,0);
  }finally{delete state.cleanupDatabase;await db.close();}
 }finally{hook.deregister();for(const key of ['PDV_TRUST_APP_SERVICE_AUTH','PDV_LOCAL_DEMO','PDV_PUBLIC_ORIGINS','PDV_PRODUCTION_ACCESS']){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}}
});
