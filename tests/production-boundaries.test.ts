import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {PGlite} from "@electric-sql/pglite";
import {readFile} from "node:fs/promises";
import {auditedDatabase} from "../lib/audited-database.ts";

test("production accepts public requests but rejects shared demo login and anonymous staff changes", async()=>{
  const env={PDV_PRODUCTION_ACCESS:"1",PDV_PUBLIC_FORMS:"1",PDV_TRUST_APP_SERVICE_AUTH:"1",PDV_ENTRA_TENANT_ID:"tenant",PDV_ENTRA_APP_ID:"app",DATABASE_URL:"postgres://configured",PDV_PUBLIC_ORIGINS:"https://camp.example.test",PDV_LOCAL_DEMO:"0",PDV_SESSION_SECRET:"s".repeat(40),PDV_LEADERSHIP_PASSWORD:"demo-password-long"};
  const previous=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));Object.assign(process.env,env);
  const globals=globalThis as unknown as {productionHeaders:Headers; productionTestDb:ReturnType<typeof auditedDatabase>|PGlite};
  globals.productionHeaders=new Headers();
  const db=new PGlite();globals.productionTestDb=db;
  const hook=registerHooks({
    resolve(s,c,next){if(s==="next/headers")return {url:"pdv:production-headers",shortCircuit:true};return next(s.startsWith('.')&&!/\.[a-z]+$/i.test(s)?s+'.ts':s,c);},
    load(url,c,next){
      if(url==="pdv:production-headers")return {format:"module",shortCircuit:true,source:'export async function headers(){return globalThis.productionHeaders;} export async function cookies(){return {get(){return {value:"leadership.9999999999999.shared-demo"}}};}'};
      if(url.endsWith('/lib/database.ts'))return {format:"module",shortCircuit:true,source:'export async function getDatabase(){return globalThis.productionTestDb;}'};
      return next(url,c);
    }
  });
  try {
    await db.exec("CREATE TABLE staff_application_season(season integer PRIMARY KEY,fee_cents integer,shirt_cents integer,due_on date,training_start date,training_end date,celebration_on date);");
    await db.exec(await readFile("db/053-individual-audit.sql","utf8"));
    const session=await import('../lib/session.ts'), api=await import('../app/api/staff-applications/route.ts');
    assert.equal(await session.currentRole(),null);
    assert.equal(session.validDemoPassword('leadership',env.PDV_LEADERSHIP_PASSWORD),false);
    const request=()=>new Request('https://camp.example.test/api/staff-applications',{method:'POST',headers:{origin:'https://camp.example.test','content-type':'application/json'},body:JSON.stringify({op:'season',season:2027,fee_cents:100,shirt_cents:200})});
    assert.equal((await api.POST(request())).status,403);
    const claims=[{typ:'tid',val:'tenant'},{typ:'roles',val:'leadership'},{typ:'oid',val:'00000000-0000-4000-8000-000000000001'},{typ:'name',val:'Individual Reviewer'}];
    const principal=()=>Buffer.from(JSON.stringify({auth_typ:'aad',role_typ:'roles',claims})).toString('base64');
    globals.productionHeaders.set('x-ms-client-principal',principal());
    assert.equal(await session.currentRole(),'leadership');
    globals.productionTestDb=auditedDatabase(db,(await session.currentIdentity())!);
    assert.equal((await api.POST(request())).status,200);
    const audit=(await db.query<Record<string, unknown>>('SELECT actor_kind,object_id,display_name FROM individual_audit')).rows;
    assert.equal(audit.length,1);assert.equal(audit[0].display_name,'Individual Reviewer');assert.equal(audit[0].object_id,claims[2].val);
    claims.pop();claims.pop();globals.productionHeaders.set('x-ms-client-principal',principal());
    assert.equal(await session.currentRole(),null); // a role claim alone is insufficient in production
    assert.equal((await api.POST(request())).status,403);
  } finally {hook.deregister();await db.close();for(const [key,value]of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
