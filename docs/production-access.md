# Production access and individual audit identity

Implementation authorization, December 18, 2026: the owner directs implementation to proceed without another counsel response. This supersedes earlier counsel-response prerequisites. See [Data retention implementation](data-retention-spec.md) for the recorded decision, existing safeguards and remaining operational work.

Implemented preparation; this does not open the current Azure fictional pilot or enable payments.
Reuse/promote the existing App Service when the production data, privacy notices, retention and operational checks are approved. A second continuously running application is not required by this design.

## Configuration

| Setting | Production value |
| --- | --- |
| `PDV_PRODUCTION_ACCESS` | `1` |
| `PDV_LOCAL_DEMO` | `0` (or removed) |
| `PDV_TRUST_APP_SERVICE_AUTH` | `1`, only behind enabled Azure App Service Authentication |
| `PDV_ENTRA_TENANT_ID`, `PDV_ENTRA_APP_ID` | Existing configured tenant and app registration |
| `DATABASE_URL` | Approved production PostgreSQL database; never the local fixture database |
| `PDV_PUBLIC_ORIGINS` | `https://camp.pdvpanama.com` |
| `PDV_PUBLIC_FORMS` | `0` until approved public cutover; then `1` |
| `PDV_YAPPY_MODE` | **`off`** |
| `PDV_YAPPY_ALLOW_LIVE` | **`0`** |

Production access disables shared demo-password sessions, even if demo passwords or an old demo cookie remain. Staff authorization requires a known single app role, the configured tenant, and an immutable Entra object ID. Gmail guests use their individual guest object in the camp app's tenant. Display names and email addresses are not authorization keys. Preserve both existing callback addresses.

Public forms have their own explicit switch and do not depend on Yappy being enabled. This includes camper registration/receipts, staff applications/private return links/references/documents, special-event registration, church-visitor registration and rental inquiries/private return links. Private links still require their existing bearer credentials and expiry. Staff operations retain their server-side role checks. Public submissions are recorded as public, not as a verified named signer.

The production mode switch does **not** approve the existing pilot privacy/consent wording, screening policies, document storage or retention. Finish those separate launch items before accepting real data. Do not remove fictional notices from a database still holding fictional examples.

## Migration and deployment order

1. Keep Azure's existing whole-site sign-in requirement and both Yappy gates disabled.
2. Apply `db/053-individual-audit.sql` as the database administrator before deploying this code. The authenticated runtime fails closed if the audit table is missing. Do not rerun fictional seeds against hosted records.
3. Grant the application database role `SELECT` on `public.individual_audit`. Keep its ownership with the migration administrator. Do **not** grant the application role `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE` or ownership on that table or schema creation/trigger-management permissions. The security-definer trigger writes audit entries. Preserve the runtime role's existing business-table permissions. Replace `actual_app_database_role` below with the existing role; do not create a new account for this example.

   ```sql
   GRANT SELECT ON public.individual_audit TO actual_app_database_role;
   REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.individual_audit FROM actual_app_database_role;
   ```

4. Deploy and test named-account sign-in, role restrictions, changes and Change history while the fictional pilot remains private. Production mode can only be enabled with demo mode off and a configured database/trusted authentication.
5. At the approved data cutover, configure the production settings above. Keep public forms off until the approved real-data notices/configuration are in place. Remove shared demo passwords from Azure configuration.
6. For public launch, leave App Service Authentication **enabled** and its Microsoft provider configured, but set unauthenticated access to **Allow anonymous requests**. The app then authorizes staff pages/actions/APIs while allowing intended public forms. Do not disable the authentication module: it validates identities and strips externally supplied identity headers. Do not expose this trusted-header application behind an unprotected origin.
7. Set `PDV_PUBLIC_FORMS=1`. In a private browser verify public forms and valid private links, then verify anonymous/wrong-role users cannot read/change staff records or download protected documents. Confirm a real staff change shows the correct tenant/object ID in Change history. Verify sign-out clears the Azure session. Reconfirm `PDV_YAPPY_MODE=off` and `PDV_YAPPY_ALLOW_LIVE=0`.

Rollback before real-data acceptance: turn public forms off and restore Azure's whole-site sign-in requirement. Keep the additive audit migration/history. Once real records exist, preserve and reconcile them; do not restore fictional seeds or reset the database.

Microsoft references: [authentication modes](https://learn.microsoft.com/en-us/azure/app-service/overview-authentication-authorization), [trusted identity headers](https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-user-identities), [sign-in and sign-out](https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-customize-sign-in-out).

## Audit coverage and limits

Migration 053 attaches row-change triggers to existing public business tables. Add/reapply the trigger attachment in future migrations that introduce tables. Successful INSERT/UPDATE/DELETE operations record time, table, record identifiers where present, operation and the authenticated tenant/object ID, role and display-name snapshot. For relationship tables without an ordinary `id`, only whitelisted record references (such as week, dorm and staff IDs) are retained. Tables with no safe identifiers have a null record ID. Scholarship codes and access-token keys are excluded. Audit rows contain no field-value snapshots, health information, documents, private URLs, tokens or payment secrets. Existing typed staff/source/witness names remain supporting information and are not the authenticated actor.

The actor is attached to the same database transaction as the change using transaction-local context, so failed transactions roll back their audit entries and pooled connections cannot inherit another person's identity. Unwrapped administrator/script changes are explicitly labelled database/maintenance; they are not attributed to a staff member. This log is application accountability, not protection against a database administrator or compromised application server. Historical records are not retroactively assigned to people.

Leadership can view the latest 100 entries at `/en/audit` or `/es/audit` using the Change history navigation link. Audit access remains leadership-only. Agree an audit retention period alongside the other production retention policies.
