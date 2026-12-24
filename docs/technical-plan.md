# Technical Plan · Camper Pilot

Implementation authorization, December 18, 2026: the owner directs implementation to proceed without another counsel response. This supersedes earlier counsel-response prerequisites. See [Data retention implementation](data-retention-spec.md) for the recorded decision, existing safeguards and remaining operational work.

**Status:** Proposed for implementation review  
**Inputs:** [Constitution](constitution.md) · [Registration specification](registration-spec.md) · [Camp operations specification](camp-operations-spec.md) · [Sensitive decisions](sensitive-decisions.md)

## Pilot outcome

Run a fictional camp week from assisted registration through departure. A family can register on a phone or submit paper for staff entry. Staff can record consent, apply a scholarship, confirm a place, check the camper in, assign a staffed dorm, and record the departure. Use the proposed live field set from the registration spec. Use the Spanish walkthrough as the staff interaction baseline.

## Architecture

- One TypeScript Next.js application on Node.js and one PostgreSQL database. Serve the public registration and staff workspace from the same app in Spanish and English. Default to Spanish and keep the selected language across pages. Translate interface text, validation messages, and camp-provided notices. Keep user-entered names and notes as entered. Keep authorization, validation, and operational writes on the server. Use versioned database migrations, repeatable fictional seed data, and local setup instructions for Windows.
- Enforce staff permissions on the server. Camp Registration handles intake, confirmation, arrival, and placement. Cabin Leaders see their assigned dorm and the camper care information relevant to that role. Camp Leadership handles unexpected release decisions and authorizes staff access. Show balance and participation permission to staff working the roster. Keep evidence and detailed health data in the appropriate restricted views.
- Use a single Azure test deployment with fictional data after local verification. Prepare a cost estimate and confirm the hosting region before provisioning. Evaluate App Service with managed PostgreSQL as the initial hosting option. Use private file storage if optional uploads are enabled. Keep GitHub deployment configuration and test evidence reviewable.

## Records and consistency

Camp Rental — Organization customers and headcount-only bookings use reserved people × explicitly entered full billable days × per-person daily rate, plus optional dated meals. Confirmed rentals share room locks and conflict checks with camps, events and visits. Versioned agreement snapshots, recorded signed acceptance, manual numbered receipts and void history preserve the commercial record. Kitchen receives a separate portion-only operational view. See [Camp Rental](camp-rental-spec.md). Apply migration 038 to hosted databases before deployment; local upgrades are automatic.

Camp transportation — Migration 026 adds weekly routes, stops, revision checks, and an audited configuration/review history. Registration snapshots the selected bus arrangements in its existing details record, independently of actual travel events. Use shared browser-safe option formatting and server-side week/journey/version validation under the same week lock used by transportation setup. See [Camp transportation](camp-transport-spec.md).

Interaction feedback — Shared forms and navigation links track actual pending work. Show the native progress cursor and a bilingual Working indicator while an action, upload, or navigation is pending. Disable the submitted form's controls, show the not-allowed cursor for unavailable controls, and block repeated submissions until completion. Keep submitted values in the request by capturing native GET form data before disabling controls. Validation and failure responses restore controls; page restoration clears navigation feedback. Track overlapping operations separately so one completed action cannot hide another action's progress. Keep keyboard behavior, existing disabled states, and reduced-motion preferences intact.

| Area | Records and rules |
| --- | --- |
| Registration | Camp season and week, camper, registration, signer and helper, contacts and home directions, health information, and transport plans. Keep confirmation, participation permission, physical presence, and finance separate. Record notice version and authorization method, including paper source and witness when applicable. |
| Places and finance | Week capacity, confirmation and release history, optional follow-up date, scholarship batch and codes, and payment entries. Confirm against the 250-place ceiling in one transaction. Allocate codes against the week's award count. Redeem a code once within its week. Store payment amount and reference separately from scholarship value. |
| Housing | Buildings and dorms, physical capacity, weekly usable beds and grouping, staff and weekly team assignments, guest occupancy, and camper placement history. Suggest a compatible dorm with room, at least two adult Cabin Leaders. Reserve one usable bed for each assigned adult Cabin Leader, and subtract guest beds and existing camper placements. Camp Counselors sleep separately. Enforce available beds and required staffing in the assignment transaction. Record override actor and reason. Keep hotel rooms in the shared housing inventory with room numbers, guest-only eligibility, and whole-room reservations. Authorize hotel bookings and guest placements in camper dorms separately. |
| Arrival and departure | Expected bus and actual arrival, boarding, departure, and pickup or destination handoff where applicable. Store actor and time. Reconcile checked-in campers against completed departures. |
| Privacy lifecycle | Separate restricted records and attachments from roster summaries. Keep sensitive values out of routine logs. Track the end of the scheduled week for retention processing. Verify identifier reduction at 15 months and deletion or anonymization at two years, including the approved handling of exports and backups. |

Use database transactions for operations that consume shared capacity. Serialize changes affecting the same camp week or weekly dorm and enforce unique code redemption in the database. Test simultaneous requests for the last place, last bed, and same code. [PostgreSQL locking documentation](https://www.postgresql.org/docs/current/explicit-locking.html)

## Build order

1. **Foundation and week setup.** Create the app, migration and seed workflow, role checks, and staff screens to configure a fictional week, building, dorms, usable beds, and Cabin Leader teams. Verify a fresh local setup and staff role boundaries.
2. **Registration through confirmation.** Build Spanish registration and staff paper intake, traceable authorization, scholarship batches and redemption, payment recording, and the confirmed roster. Support sending a consent link through the staff-selected channel during the pilot. Test that missing participation permission and payment can remain visible when a place is confirmed. Test the weekly limit and scholarship rules.
3. **Arrival through departure.** Build bus check-in, dorm suggestions and overrides, and departure reconciliation. Test arrival on a different bus, pending permission, no eligible bed, and a valid override. Exercise return bus and authorized pickup as separate paths.
4. **Team rehearsal.** Run the full flow with fictional records in a clean environment. Verify role boundaries, privacy-sensitive paths, and a printable arrival roster. Capture feedback on steps staff find hard to complete. Run build, type checking, integration tests against PostgreSQL, and a browser walkthrough before handing it over.

## Church visits extension

The [Church visits specification](church-visits-spec.md) records the agreed group registration, church responsibility acknowledgment, housing, daily itinerary, meals, transportation, and estimated costs. Follow its proposed build order for implementation. [PDV-002](sensitive-decisions.md#pdv-002--church-visit-permissions-and-supervision) records the permissions and supervision decision.

Special events housing now uses a parallel reviewed workflow over the same reserved room inventory. Migration 025 adds event room arrangements, attendee placements, revision and publication state, and change history. Leadership generates group-aware suggestions, overrides and locks assignments, reviews accessibility and split-group requests, and publishes the staff room list. Event and attendee changes invalidate publication. Adult supervision is optional per event and consumes an attendee's existing bed rather than an extra reserved bed. See the [Special events specification](special-events-spec.md) for lifecycle and deployment details.

## Before using real camper records

Use the [Azure staging checklist](azure-staging-checklist.md) to verify the hosted pilot and carry the agreed sign-in and access model into production.

Confirm real dorms and Cabin Leader teams, staff accounts and permissions, Spanish notices and permission forms, and the practical retention rules for attachments, incidents, and finance. Implement and verify those retention rules, configure production authentication, confirm the Azure cost and region, and test backup restoration. Keep receipt uploads conditional on the camp's deposit-verification workflow. Confirm who configures weekly housing, who may book hotel rooms, who may place guests in camper dorms, and who records destination handoffs.


Production access and individual audit implementation: see [Production access](production-access.md) for the separate public-form switch, individual Entra attribution, required migration 053 and staged activation. The existing fictional Azure pilot remains private; Yappy real payments remain disabled.


Staff navigation - Daily operations stay visible on desktop. Setup, other activities and administration use click/tap dropdowns, one open at a time, with the active group indicated. Lists overlay desktop content; mobile keeps the Menu button and stacks opened lists. Escape closes a dropdown and returns focus to its button; a subsequent Escape closes the mobile Menu. Outside clicks, leaving navigation with keyboard focus and normal navigation close the lists. Arrow Down/Up on a group button opens and focuses its first/last link; ordinary Tab and Enter remain available. A separate bilingual breadcrumb always identifies the group and current page, including when menus are closed. Group controls never repeat the selected destination underneath them. Existing server-built role visibility, routes and week parameters are unchanged.
