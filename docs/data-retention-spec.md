# Data retention implementation

## Authorization recorded December 18, 2026

The project owner reports that the camp's attorney was notified and directs implementation to proceed without waiting for a further response. Record this as the owner's authorization, not as a legal opinion or a documented response from the attorney. This decision supersedes earlier requirements to await counsel's response in the registration, staff application, insurance, visitor and production-readiness specifications.

Continue the existing operational choices: separate explicit collection and participation authorization, age-appropriate signers, optional promotional-image permission, purpose-limited camper insurance identifiers without ID-image uploads, confidential staff screening/references and role-based access. No extra legal-signoff prompt is introduced. This authorization does not supply missing business details such as retention periods, actual policy documents, insurer transfer instructions or the camp's privacy contact.

## Agreed camper schedule

Use the end of the scheduled week for all camper ages. At 15 calendar months, review replacing names with initials, reducing identifiers and sensitive information, restricting remaining access and removing attachments. At two years, review removing individual records while retaining genuinely anonymized aggregate statistics, subject to documented exceptions. Initials alone are not anonymization. The milestones are not overlapping buckets: the 15-month group stops when the two-year milestone is reached.

The existing signed-form implementation uses a 15-month expiry from week end, falling back to intake when the week has no end date. Preserve that behavior; do not silently apply the intake fallback to the entire camper record. Missing week ends need operational correction. The report does not run the signed-form purge or any new cleanup.

## Leadership preview

`/en/retention` and `/es/retention` provide a read-only report, accessible from leadership navigation. Authorization is checked before accessing the database. The selected as-of date is explicitly displayed, validated and parameterized; PostgreSQL calendar intervals handle month ends and leap years. The forecast itself remains read-only. The explicit cleanup workflow below requires migration 054 and restricted app grants.

Show only aggregate counts per camp week, scheduled milestone dates, signed forms due, insurance records due, uncompleted arrivals/departures and finance dependencies. Show separate counts for staff applications/documents/directory, visitor and event records, rental contacts/agreements, payment records, Yappy transaction references and individual audit history. Counts can overlap. Never return individual names, record IDs, government identifiers, private answers, document bytes, contact details, private links or transaction values in this report. Week names are existing camp configuration, visible only to leadership.

Candidate counts indicate a scheduled review, not verified eligibility for deletion or evidence of completed cleanup. The separate cleanup panel provides explicitly approved actions; there is no automatic camper cleanup job. Verify that previewing neither alters records nor adds audit entries. Existing signed-form expiry/purge behavior remains separate.

## Operational decisions and remaining implementation

| Area | Basis / next work |
| --- | --- |
| Camper details and insurance | Existing 15-month / two-year schedule. Build a field/dependency map covering health/contact/signer data and snapshots in correction, housing, transport and review history. The earlier idea of a three-month insurance-ID period is not an adopted policy and is not enabled. |
| Incidents, unresolved departures and holds | Establish how leadership records, reviews and releases exceptions. A missing departure is one detectable dependency; the preview does not claim to detect all incident/retention holds. |
| Staff applications, references, screening and documents | Set periods for unsuccessful/draft/withdrawn applications and serving staff, including related review history. Do not silently reuse camper periods. Preserve confidential handling and readiness requirements. |
| Church visitors and special events | Set category-specific periods and complete the actual notices/contact information. Existing declared authorization routes proceed on the owner's instruction. Existing supervision/age rules remain in force. |
| Finance, rental agreements and Yappy | Set retention periods and identify reconciled/voided/open items before unlinking personal records. Preserve amounts, references and financial continuity. Real payments stay disabled. |
| Individual audit history | Set a period and treatment of actor/record identifiers. Do not present metadata as permanently anonymous. Keep application writes to audit history prohibited. |
| Exports and delivered files | Assign responsibility for distributed spreadsheets, PDFs and email attachments; database cleanup alone cannot remove those copies. |
| Backups and recovery | Verify actual backup expiry and rehearse restore into an isolated environment. A restore runbook must reapply completed retention actions before restored data becomes accessible. The app cannot certify backup expiry from database rows. |
| Private document operations | Complete malware handling, access verification and approved storage/backup procedures. The owner's instruction removes a response gate, not these engineering tasks. |

Camper cleanup is implemented as described below; the other categories remain separate decisions. Do not bulk-delete current pilot data as part of this preview. Keep Azure's whole-site sign-in requirement and Yappy mode `off` / live permission `0`.


## Camper cleanup workflow (policy camper-15m-24m-v1)

The owner approved camper cleanup with leadership approval and explicit holds. The bilingual retention page includes a separate state-changing panel. A named Camp Leadership identity is required for the API in Azure; shared demo leadership is permitted only in explicitly local fictional mode. All mutations require a matching approved browser origin. Visiting the page or choosing a forecast date never performs cleanup.

1. Locate the camper by registration reference before removal, or by archive ID afterwards. Add incident, finance, media/evidence or other holds, with a minimal reason and review date. A passed review date flags overdue review and never releases a hold. Leadership must record a reason to release it.
2. Choose a week and a cutoff no later than the server's Panama date. Prepare a proposal of at most 100 eligible records. Proposals expire after 15 minutes. Future report forecasts cannot authorize early removal.
3. Review the aggregate counts and record all exceptions as holds. Explicitly confirm the irreversible action. A leader may prepare and approve the same proposal; this is not a two-person approval rule.
4. Approval rechecks the policy, row versions, source and child dependencies under transaction locks. New holds or changed records invalidate the proposal. Unknown foreign-key dependencies fail closed. A failure rolls back the entire batch. Repeated approval of a completed batch does not repeat deletion or counters.
5. Review completed receipts and prepare another proposal if more than 100 records are eligible. Receipts contain policy/cutoff, aggregate results and individual staff approval metadata, never copies of camper answers or a persisted target-ID list. Prepared fingerprints are cleared after completion or detected changes.

### Field and dependency treatment

At 15 months, remove the original registration and its details JSON, contacts, full names, DOB, signer names, health/diet/medication/accommodation data, government ID/nationality, signed-form bytes and metadata, insurance-change history, review notes, placement and operation snapshots, and per-camper transport history. Delete original attendance, housing and departure rows after deriving only general completion/method facts. The original registration/receipt link stops resolving, and normal operational rosters cannot query the archive.

The separate leadership-only archive has a new random ID, initials, broad age band (7–11, 12–17, 18+, other), scheduled week and its frozen end date, intake channel, registration/participation/photo decisions, authorization date/notice version/signer category, attendance/departure completion and general travel method. It contains no original registration ID, date of birth, signer name, contact, health answer, stop/cabin/person assignments or free text. Initials and these combinations remain restricted personal information.

At two years, remove the individual archive (or remove an overdue original directly) and increment aggregate season, week and broad age counters. No person-level statistics or permanent camper IDs are created. The console suppresses totals below five, nonzero outcome/complement cells below five, and all week/age breakdowns when any corresponding bucket is sparse. Counters cover registrations, confirmations, attendance, completed departures and general bus usage. No financial statistics are inferred.

### Blockers and held documents

Any payment entry, Yappy order, redeemed scholarship, recorded positive registration/week fee, unresolved arrival/departure or incomplete required handoff prevents removal. Financial records are neither deleted nor unlinked: their retention policy has not been agreed. This conservative rule also blocks fully paid/closed financial records. A positive fee alone is enough to preserve the camper until finance treatment is defined. An explicitly voided arrival does not indicate an outstanding departure.

Active holds prevent camper cleanup and protect signed forms from the existing expiry purge. A database trigger preserves held/blocked forms even when the older migration 014 is reapplied during local upgrades. Leadership may download expired forms protected by an explicit hold; other roles retain the existing expiry restriction. Files already purged before a hold was placed cannot be recovered by adding a hold.

Individual audit history is unchanged and has its own unresolved retention policy; record/actor metadata must not be described as permanently anonymous. Non-camper operational configuration and global transport history are preserved.

### Deployment and restore runbook

Apply `db/054-camper-retention.sql` after 053 on hosted PostgreSQL before deploying this code. Local startup applies it automatically. For a restricted runtime role, grant SELECT/INSERT/UPDATE/DELETE only on the four new tables (`camper_retention_archive`, `camper_retention_hold`, `camper_cleanup_batch`, `camper_retention_statistics`) in addition to existing business-table access. Keep direct audit writes prohibited. Migration 054 creates no campers and invokes no camper cleanup. Run migrations as the existing schema owner so audit-trigger ownership remains correct.

Do not run cleanup against actual pilot records as part of deployment. Keep whole-site Azure authentication required, no public excluded paths, `PDV_YAPPY_MODE=off` and live permission `0`.

Before exposing any restored database: restore into an isolated environment, obtain the latest hold register and cleanup receipts from the current system, reapply missing holds (including later releases only after leadership review), prepare fresh proposals for completed retention cutoffs, review and approve again, and verify original links/files are gone before opening access. Do not replay old batch IDs as proof that restored records were cleaned. Fictional PGlite snapshot/restore tests exercise fresh proposal/approval and preservation of restored holds; an Azure PostgreSQL restore and actual backup expiry still require an operational rehearsal. Exports, emailed files and provider backups require their owners' separate deletion/expiry procedures.
