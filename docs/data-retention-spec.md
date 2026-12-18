# Data retention implementation

## Authorization recorded December 18, 2026

The project owner reports that the camp's attorney was notified and directs implementation to proceed without waiting for a further response. Record this as the owner's authorization, not as a legal opinion or a documented response from the attorney. This decision supersedes earlier requirements to await counsel's response in the registration, staff application, insurance, visitor and production-readiness specifications.

Continue the existing operational choices: separate explicit collection and participation authorization, age-appropriate signers, optional promotional-image permission, purpose-limited camper insurance identifiers without ID-image uploads, confidential staff screening/references and role-based access. No extra legal-signoff prompt is introduced. This authorization does not supply missing business details such as retention periods, actual policy documents, insurer transfer instructions or the camp's privacy contact.

## Agreed camper schedule

Use the end of the scheduled week for all camper ages. At 15 calendar months, review replacing names with initials, reducing identifiers and sensitive information, restricting remaining access and removing attachments. At two years, review removing individual records while retaining genuinely anonymized aggregate statistics, subject to documented exceptions. Initials alone are not anonymization. The milestones are not overlapping buckets: the 15-month group stops when the two-year milestone is reached.

The existing signed-form implementation uses a 15-month expiry from week end, falling back to intake when the week has no end date. Preserve that behavior; do not silently apply the intake fallback to the entire camper record. Missing week ends need operational correction. The report does not run the signed-form purge or any new cleanup.

## Leadership preview

`/en/retention` and `/es/retention` provide a read-only report, accessible from leadership navigation. Authorization is checked before accessing the database. The selected as-of date is explicitly displayed, validated and parameterized; PostgreSQL calendar intervals handle month ends and leap years. No schema migration or new database grant is required.

Show only aggregate counts per camp week, scheduled milestone dates, signed forms due, insurance records due, uncompleted arrivals/departures and finance dependencies. Show separate counts for staff applications/documents/directory, visitor and event records, rental contacts/agreements, payment records, Yappy transaction references and individual audit history. Counts can overlap. Never return individual names, record IDs, government identifiers, private answers, document bytes, contact details, private links or transaction values in this report. Week names are existing camp configuration, visible only to leadership.

Candidate counts indicate a scheduled review, not verified eligibility for deletion or evidence of completed cleanup. There are no delete/anonymize controls, background cleanup job or state-changing API in this release. Verify that previewing neither alters records nor adds audit entries. Existing signed-form expiry/purge behavior remains separate.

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

After these operational decisions, implement cleanup with explicit leadership review, transactional consistency, minimal receipts, exception handling and fictional restore/recovery tests. Do not bulk-delete current pilot data as part of this preview. Keep Azure's whole-site sign-in requirement and Yappy mode `off` / live permission `0`.
