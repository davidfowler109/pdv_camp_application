import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {registerHooks} from 'node:module';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';
import {parseCamperInsurance} from '../lib/camper-insurance-fields.ts';
import {camperInsurance,writeCamperInsurance} from '../lib/camper-insurance.ts';
const form=(values:Record<string,string|number>)=>{const f=new FormData();for(const [key,value]of Object.entries(values))f.set(key,String(value));return f;};

test('insurance accepts text IDs with leading zeros and international nationality; rejects missing or excessive values',()=>{
 const values={governmentId:'  0000123-DEMO  ',nationality:'  Panamá / Otra nacionalidad ficticia  '};
 assert.deepEqual(parseCamperInsurance(form(values)),{governmentId:'0000123-DEMO',nationality:'Panamá / Otra nacionalidad ficticia'});
 for(const key of ['governmentId','nationality'] as const){for(const value of ['', '   ', 'x'.repeat(101), 'bad\nvalue'])assert.equal(parseCamperInsurance(form({...values,[key]:value})),null);}
});

test('legacy campers stay unchanged; restricted insurance corrections require revision, actor and reason without copying IDs into history',async()=>{
 const db=new PGlite();try{
  for(const file of(await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
  const week=(await db.query<{id:number}>("INSERT INTO camp_week(name,minimum_age,maximum_age,capacity) VALUES('Fictional insurance week',7,12,100) RETURNING id")).rows[0].id;
  const id=randomUUID();await db.query("INSERT INTO registration(id,week_id,first_name,last_name,date_of_birth,gender_group,intake_channel,participation,notice_version,authorized_on,signer_role,signer_name,details) VALUES($1,$2,'Fictional','Camper','2016-01-01','female','desk','pending','pilot-2','2026-01-01','guardian','Fictional guardian','{}')",[id,week]);
  assert.equal(await camperInsurance(db,id),undefined);
  const values={id,revision:0,governmentId:'0000123-DEMO',nationality:'Fictional nationality',actor:'Fictional recorder',reason:'Insurance follow-up'};
  const apply=(extra:Record<string,string|number>={})=>db.transaction(tx=>writeCamperInsurance(tx,form({...values,...extra})));
  for(const extra of [{governmentId:''},{nationality:''},{actor:''},{reason:''}] as Record<string,string>[])assert.equal((await apply(extra)).status,'invalid');
  assert.equal(await camperInsurance(db,id),undefined);
  assert.equal((await apply()).status,'saved');assert.deepEqual(await camperInsurance(db,id),{governmentId:values.governmentId,nationality:values.nationality,revision:1});
  assert.equal((await apply({governmentId:'STALE-ID'})).status,'stale');
  assert.equal((await apply({revision:1,governmentId:'NEW-DEMO-PASSPORT',reason:'Corrected fictional passport'})).status,'saved');
  assert.equal((await camperInsurance(db,id))?.governmentId,'NEW-DEMO-PASSPORT');
  const history=(await db.query<{fields_changed:string[];recorded_by:string}>('SELECT * FROM camper_insurance_change WHERE registration_id=$1 ORDER BY revision',[id])).rows;
  assert.equal(history.length,2);assert.deepEqual(history[1].fields_changed,['governmentId']);assert.equal(history[1].recorded_by,values.actor);
  assert.ok(!JSON.stringify(history).includes(values.governmentId));assert.ok(!JSON.stringify(history).includes('NEW-DEMO-PASSPORT'));
  const registration=(await db.query<{details:unknown;notice_version:string}>('SELECT details,notice_version FROM registration WHERE id=$1',[id])).rows[0];
  assert.deepEqual(registration.details,{});assert.equal(registration.notice_version,'pilot-2');
  assert.equal((await db.query('SELECT * FROM registration_review_event WHERE registration_id=$1',[id])).rows.length,0);
  assert.equal((await apply({id:randomUUID(),revision:0})).status,'invalid');
 }finally{await db.close();}
});

test('camper submission saves insurance atomically; only registration and leadership can correct it',async()=>{
 const db=new PGlite(),previousDemo=process.env.PDV_LOCAL_DEMO;
 const state=globalThis as unknown as {insuranceTestDb?:PGlite;insuranceTestRole?:string};state.insuranceTestDb=db;state.insuranceTestRole='registration';process.env.PDV_LOCAL_DEMO='1';
 const hook=registerHooks({resolve(specifier,context,next){
  if(['next/navigation','next/cache'].includes(specifier))return {url:'insurance-test:'+specifier,shortCircuit:true};
  if(specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier)){for(const ext of ['.ts','.tsx']){const candidate=new URL(specifier+ext,context.parentURL);if(existsSync(fileURLToPath(candidate)))return next(candidate.href,context);}}return next(specifier,context);
 },load(url,context,next){
  const stub=(source:string)=>({format:'module' as const,shortCircuit:true,source});
  if(url==='insurance-test:next/cache')return stub('export function revalidatePath(){}');
  if(url==='insurance-test:next/navigation')return stub('export function redirect(url){throw Error(url);}');
  if(url.endsWith('/lib/database.ts'))return stub('export async function getDatabase(){return globalThis.insuranceTestDb;}');
  if(url.endsWith('/lib/session.ts'))return stub('export async function currentRole(){return globalThis.insuranceTestRole;}');
  if(url.endsWith('.ts')||url.endsWith('.tsx'))return stub(ts.transpileModule(readFileSync(fileURLToPath(url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}}).outputText);
  return next(url,context);
 }});
 try{
  for(const file of(await readdir('db')).filter(n=>/^\d{3}-.+\.sql$/.test(n)).sort())await db.exec(await readFile('db/'+file,'utf8'));
  const week=(await db.query<{id:number}>("INSERT INTO camp_week(name,minimum_age,maximum_age,capacity) VALUES('Fictional insurance submission',7,12,100) RETURNING id")).rows[0].id;
  const {submitRegistration}=await import('../app/[locale]/registration-actions.ts');
  const {saveCamperInsurance}=await import('../app/[locale]/intake/[id]/insurance-action.ts');
  const id=randomUUID(),data=form({id,week,authorization:'yes',signerRole:'guardian',signer:'Fictional guardian',signerRelationship:'Parent',first:'Fictional',last:'Camper',birth:'2016-01-01',group:'female',home:'Sample address',contact:'Sample guardian',relationship:'Parent',contactRoute:'DEMO',helperRole:'none',recorder:'Fictional staff',food:'none',diet:'none',medication:'none',medicationAllergy:'none',accommodation:'none',arrival:'own',departure:'own',participation:'pending',photoPermission:'declined',governmentId:'0000123-DEMO',nationality:'Fictional nationality'});
  data.delete('nationality');assert.equal(await submitRegistration('desk',null,data),'invalid');assert.equal((await db.query('SELECT id FROM registration WHERE id=$1',[id])).rows.length,0);
  data.set('nationality','Fictional nationality');assert.equal(await submitRegistration('desk',null,data),'saved');
  assert.equal((await camperInsurance(db,id))?.governmentId,'0000123-DEMO');
  const saved=(await db.query<{details:Record<string,string>;notice_version:string}>('SELECT details,notice_version FROM registration WHERE id=$1',[id])).rows[0];
  assert.equal(saved.notice_version,'pilot-3');assert.equal(saved.details.governmentId,undefined);assert.equal(saved.details.nationality,undefined);
  assert.equal(await submitRegistration('desk',null,data),'saved');assert.equal((await camperInsurance(db,id))?.revision,1);
  const correction=form({id,revision:1,governmentId:'NEW-DEMO-PASSPORT',nationality:'Fictional nationality',actor:'Fictional registrar',reason:'Corrected number'});
  for(const role of ['kitchen','guide','health',undefined]){state.insuranceTestRole=role;assert.equal((await saveCamperInsurance(null,correction)).status,'denied');}
  assert.equal((await camperInsurance(db,id))?.governmentId,'0000123-DEMO');
  for(const role of ['registration','leadership']){state.insuranceTestRole=role;correction.set('revision',String((await camperInsurance(db,id))!.revision));correction.set('governmentId',role+'-DEMO');assert.equal((await saveCamperInsurance(null,correction)).status,'saved');}
 }finally{hook.deregister();await db.close();delete state.insuranceTestDb;delete state.insuranceTestRole;if(previousDemo===undefined)delete process.env.PDV_LOCAL_DEMO;else process.env.PDV_LOCAL_DEMO=previousDemo;}
});
