import type { Database } from "./database";
import type { StaffIdentity } from "./app-service-role";

export interface TransactionStore extends Database {
  transaction<T>(run: (tx: Database) => Promise<T>): Promise<T>;
}
export type AuditActor = StaffIdentity | {kind: "public" | "demo"; role?: string};

// Capture the actor per request, never on the cached pool. SET LOCAL expires on both
// commit and rollback; a pooled connection cannot pass its identity to the next caller.
export function auditedDatabase(store: TransactionStore, actor: AuditActor): TransactionStore {
  const context = JSON.stringify(actor);
  async function transaction<T>(run: (tx: Database) => Promise<T>): Promise<T> {
    return store.transaction(async tx => {
      await tx.query("SELECT set_config('pdv.audit_actor', $1, true)", [context]);
      return run(tx);
    });
  }
  return {
    transaction,
    query: (sql, values) => transaction(tx => tx.query(sql, values)),
  };
}
