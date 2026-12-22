import { assertProductionAccessConfiguration } from "./access-config";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";

export interface Database {
  query<T extends Record<string, unknown> = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<{ rows: T[] }>;
}

interface Store extends Database {
  transaction<T>(run: (tx: Database) => Promise<T>): Promise<T>;
}

async function open(): Promise<Store> {
  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    return {
      query: (sql, values) => pool.query(sql, values),
      async transaction(run) {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const result = await run(client);
          await client.query("COMMIT");
          return result;
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      },
    };
  }

  if (process.env.PDV_LOCAL_DEMO !== "1") throw new Error("Database configuration required");
  await mkdir(".local", { recursive: true });
  // A staged pilot can become active without moving or overwriting the previous database.
  const pointer = await readFile(".local/active-database", "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return "camp";
  });
  const folder = pointer.trim();
  if (folder !== "camp" && !/^pilot-2027-[a-zA-Z0-9]+$/.test(folder)) throw new Error("Invalid local pilot database");
  return new PGlite(path.resolve(".local", folder));
}

const migrationFiles = ["001-foundation.sql", "002-registration.sql", "003-staff-review.sql", "004-follow-up-reason.sql", "005-housing-inventory.sql", "006-desk-intake.sql", "007-check-in.sql", "008-departure.sql", "009-operational-corrections.sql", "010-open-ended-age-groups.sql", "011-weekly-staff.sql", "012-special-events.sql", "013-event-registration.sql", "014-signed-paper-forms.sql", "015-scholarship-distribution.sql", "016-scholarship-missionary.sql", "017-camp-payment.sql", "018-church-visits.sql", "019-church-visitor-registration.sql", "020-church-visit-housing.sql", "021-church-visit-attendance.sql", "022-church-visit-itinerary.sql", "023-visit-estimate-sharing.sql", "024-event-food-needs.sql", "025-event-housing.sql", "026-camp-transport.sql", "027-transport-review-audit.sql", "028-staff-applications.sql", "029-staff-application-corrections.sql", "030-volunteer-requirements.sql", "031-staff-availability.sql", "032-camp-rules-document.sql", "033-camp-reviews.sql", "034-scholarship-expiration.sql", "035-cabin-age-groups.sql", "036-cabin-group-plans.sql", "037-maintenance-volunteers.sql", "038-camp-rentals.sql", "039-rental-inquiries.sql", "040-rental-deletion.sql", "041-rental-meal-needs.sql", "042-combined-meal-plan.sql", "043-rental-lodging-services.sql", "044-rental-email-settings.sql", "045-rental-package-pricing.sql", "046-rental-customer-directory.sql", "047-camper-insurance.sql", "048-rental-email-branding.sql", "049-rental-quote-adjustments.sql", "050-scholarship-coupons.sql", "051-yappy-payments.sql", "052-yappy-transaction-id.sql", "053-individual-audit.sql", "054-camper-retention.sql"];

async function upgradeLocal(db: PGlite): Promise<Store> {
  const migrations = await Promise.all(migrationFiles.map(file => readFile(path.resolve("db", file), "utf8")));
  const seed = await readFile(path.resolve("db/fictional-seed.sql"), "utf8");
  await db.transaction(async tx => {
    for (const migration of migrations) await tx.exec(migration);
    const { rows } = await tx.query("SELECT id FROM camp_week LIMIT 1");
    if (!rows.length) await tx.exec(seed);
  });
  return db;
}

const runtime = globalThis as typeof globalThis & {
  pdvStore?: Promise<Store>;
  pdvLocalUpgrade?: { store: Promise<Store>; version: string | undefined; ready: Promise<Store> };
};

function getStore(): Promise<Store> {
  runtime.pdvStore ??= open().catch(error => {
    runtime.pdvStore = undefined;
    throw error;
  });
  const store = runtime.pdvStore;
  if (process.env.DATABASE_URL) return store;

  // Next.js can reload this module while the previous local connection is still open.
  const version = migrationFiles.at(-1);
  const previous = runtime.pdvLocalUpgrade;
  if (previous?.store === store && previous.version === version) return previous.ready;
  const ready = (previous?.store === store ? previous.ready : store)
    .then(db => upgradeLocal(db as PGlite))
    .catch(error => {
      if (runtime.pdvLocalUpgrade?.ready === ready) runtime.pdvLocalUpgrade = undefined;
      throw error;
    });
  runtime.pdvLocalUpgrade = { store, version, ready };
  return ready;
}

export async function getDatabase(): Promise<Store> {
  assertProductionAccessConfiguration();
  const store = await getStore();
  if (process.env.PDV_PRODUCTION_ACCESS !== "1" && process.env.PDV_TRUST_APP_SERVICE_AUTH !== "1") return store;
  const auditReady = await store.query("SELECT to_regclass('public.individual_audit')::text AS audit_table");
  if (!auditReady.rows[0]?.audit_table) throw new Error("Apply individual audit migration before enabling authenticated access");
  const [{currentIdentity}, {auditedDatabase}] = await Promise.all([import("./session"), import("./audited-database")]);
  return auditedDatabase(store, await currentIdentity() || {kind: "public"});
}
