import test from "node:test";
import assert from "node:assert/strict";
import {publicFormsEnabled, demoLoginEnabled} from "../lib/access-config.ts";
import {appServiceIdentity} from "../lib/app-service-role.ts";

const config = {PDV_PRODUCTION_ACCESS:"1",PDV_PUBLIC_FORMS:"1",PDV_TRUST_APP_SERVICE_AUTH:"1",PDV_ENTRA_TENANT_ID:"tenant",PDV_ENTRA_APP_ID:"app",DATABASE_URL:"postgres://configured",PDV_PUBLIC_ORIGINS:"https://camp.example.test"};
test("production public forms require an explicit cutover, trusted authentication and no demo mode", () => {
  assert.equal(publicFormsEnabled({}), false);
  assert.equal(publicFormsEnabled({PDV_LOCAL_DEMO:"1"}), true);
  assert.equal(publicFormsEnabled(config), true);
  for (const key of Object.keys(config)) assert.equal(publicFormsEnabled({...config,[key]:undefined}),false,key);
  assert.equal(publicFormsEnabled({...config,PDV_LOCAL_DEMO:"1"}),false);
  assert.equal(publicFormsEnabled({...config,PDV_PUBLIC_ORIGINS:"https://camp.example.test,bad"}),false);
  assert.equal(demoLoginEnabled({...config,PDV_LOCAL_DEMO:"1"}),false);
});
const oid="00000000-0000-4000-8000-000000000001";
const encode=(claims:unknown[])=>Buffer.from(JSON.stringify({auth_typ:"aad",role_typ:"roles",claims})).toString("base64");
const claims=[{typ:"tid",val:"tenant"},{typ:"aud",val:"app"},{typ:"roles",val:"leadership"},{typ:"oid",val:oid},{typ:"name",val:"Fictional Reviewer"}];
test("individual identity requires immutable object ID and verified tenant and role",()=>{
  assert.deepEqual(appServiceIdentity(encode(claims),"tenant","app"),{kind:"staff",tenantId:"tenant",objectId:oid,displayName:"Fictional Reviewer",role:"leadership"});
  for(const typ of ["oid","tid","roles"])assert.equal(appServiceIdentity(encode(claims.filter(c=>c.typ!==typ)),"tenant","app"),null);
  for(const typ of ["oid","tid","aud","roles"])assert.equal(appServiceIdentity(encode(claims.map(c=>c.typ===typ?{...c,val:"wrong"}:c)),"tenant","app"),null);
  assert.equal(appServiceIdentity(encode([...claims,{typ:"http://schemas.microsoft.com/identity/claims/objectidentifier",val:"00000000-0000-4000-8000-000000000002"}]),"tenant","app"),null);
});
