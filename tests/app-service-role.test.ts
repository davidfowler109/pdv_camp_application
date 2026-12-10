import test from "node:test";
import assert from "node:assert/strict";
import { appServiceRole } from "../lib/app-service-role.ts";
const tenant = "test-tenant", app = "test-app";
const encode = (claims: unknown[], extra = {}) => Buffer.from(JSON.stringify({auth_typ:"aad", role_typ:"roles", claims, ...extra})).toString("base64");
const tid = {typ:"tid",val:tenant};
test("App Service maps only a single known role from the expected tenant", () => {
  assert.equal(appServiceRole(encode([tid,{typ:"roles",val:"leadership"}]),tenant,app),"leadership");
  assert.equal(appServiceRole(encode([{typ:"http://schemas.microsoft.com/identity/claims/tenantid",val:tenant},{typ:"http://schemas.microsoft.com/ws/2008/06/identity/claims/role",val:"kitchen"}],{role_typ:"http://schemas.microsoft.com/ws/2008/06/identity/claims/role"}),tenant,app),"kitchen");
  for (const claims of [[],[{typ:"roles",val:"leadership"}],[{typ:"tid",val:"wrong"},{typ:"roles",val:"leadership"}],[tid,{typ:"aud",val:"wrong"},{typ:"roles",val:"leadership"}],[tid,{typ:"roles",val:"owner"}],[tid,{typ:"roles",val:"leadership"},{typ:"roles",val:"health"}],[tid,{typ:"email",val:"leadership"}],[tid,null]]) assert.equal(appServiceRole(encode(claims),tenant,app),null);
  assert.equal(appServiceRole(encode([tid,{typ:"roles",val:"leadership"}],{auth_typ:"other"}),tenant,app),null);
  assert.equal(appServiceRole(encode([tid,{typ:"roles",val:"leadership"}],{role_typ:"email"}),tenant,app),null);
  for(const value of [null,"garbage","!!!!","a".repeat(65537)]) assert.equal(appServiceRole(value,tenant,app),null);
  assert.equal(appServiceRole(encode([tid,{typ:"roles",val:"leadership"}]),"",app),null);
});
