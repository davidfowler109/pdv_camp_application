type Environment = Readonly<Record<string, string | undefined>>;

export function productionAccess(env: Environment = process.env): boolean {
  return env.PDV_PRODUCTION_ACCESS === "1";
}

// Public access is a separate, deliberate cutover. A mixed demo/production setup fails closed.
export function publicFormsEnabled(env: Environment = process.env): boolean {
  if (!productionAccess(env)) return env.PDV_LOCAL_DEMO === "1";
  return env.PDV_LOCAL_DEMO !== "1" && env.PDV_PUBLIC_FORMS === "1" &&
    env.PDV_TRUST_APP_SERVICE_AUTH === "1" && Boolean(env.PDV_ENTRA_TENANT_ID) &&
    Boolean(env.PDV_ENTRA_APP_ID) && Boolean(env.DATABASE_URL) &&
    Boolean(env.PDV_PUBLIC_ORIGINS) && env.PDV_PUBLIC_ORIGINS!.split(",").every(origin => {
      try { const url = new URL(origin.trim()); return url.protocol === "https:" && url.origin === origin.trim(); }
      catch { return false; }
    });
}

export function demoLoginEnabled(env: Environment = process.env): boolean {
  return !productionAccess(env) && env.PDV_LOCAL_DEMO === "1";
}

export function assertProductionAccessConfiguration(env: Environment = process.env): void {
  if (productionAccess(env) && (env.PDV_LOCAL_DEMO === "1" || !env.DATABASE_URL ||
      env.PDV_TRUST_APP_SERVICE_AUTH !== "1" || !env.PDV_ENTRA_TENANT_ID || !env.PDV_ENTRA_APP_ID)) {
    throw new Error("Production access requires a configured database and trusted individual authentication; disable demo mode");
  }
}
