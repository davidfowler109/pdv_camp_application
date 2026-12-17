import { Buffer } from "node:buffer";

export type AppRole = "leadership" | "registration" | "guide" | "health" | "kitchen";
const knownRoles: readonly string[] = ["leadership", "registration", "guide", "health", "kitchen"];

// Trust this header only behind App Service authentication, which strips client-supplied identity headers.
export function appServiceRole(encoded: string | null, tenantId: string, appId: string): AppRole | null {
  if (!encoded || encoded.length > 65536 || !tenantId || !appId || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return null;
  try {
    const principal = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
    if (principal.auth_typ !== "aad" || !Array.isArray(principal.claims)) return null;
    const claims: {typ: string; val: string}[] = principal.claims;
    if (claims.some(c => !c || typeof c.typ !== "string" || typeof c.val !== "string")) return null;
    const tenants = claims.filter(c => ["tid", "http://schemas.microsoft.com/identity/claims/tenantid"].includes(c.typ));
    if (!tenants.length || tenants.some(c => c.val !== tenantId)) return null;
    const audiences = claims.filter(c => c.typ === "aud");
    if (audiences.some(c => c.val !== appId && c.val !== "api://" + appId)) return null;
    const roleType = principal.role_typ || "roles";
    if (!["roles", "http://schemas.microsoft.com/ws/2008/06/identity/claims/role"].includes(roleType)) return null;
    const assigned = [...new Set(claims.filter(c => c.typ === roleType && knownRoles.includes(c.val)).map(c => c.val))];
    return assigned.length === 1 ? assigned[0] as AppRole : null;
  } catch { return null; }
}

export interface StaffIdentity {
  kind: "staff";
  tenantId: string;
  objectId: string;
  displayName: string;
  role: AppRole;
}

// Object ID is immutable within the tenant; email/display name alone is never an identity.
export function appServiceIdentity(encoded: string | null, tenantId: string, appId: string): StaffIdentity | null {
  const role = appServiceRole(encoded, tenantId, appId);
  if (!role || !encoded) return null;
  const claims: {typ: string; val: string}[] = JSON.parse(Buffer.from(encoded, "base64").toString("utf8")).claims;
  const ids = claims.filter(c => ["oid", "http://schemas.microsoft.com/identity/claims/objectidentifier"].includes(c.typ)).map(c => c.val);
  if (!ids.length || ids.some(id => id !== ids[0]) || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(ids[0])) return null;
  const name = claims.find(c => ["name", "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name"].includes(c.typ))?.val;
  return {kind: "staff", tenantId, objectId: ids[0].toLowerCase(), displayName: (name || ids[0]).slice(0, 200), role};
}
