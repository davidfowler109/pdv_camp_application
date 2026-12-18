# Sensitive Decisions

Implementation authorization, December 18, 2026: the owner directs implementation to proceed without another counsel response. This supersedes earlier counsel-response prerequisites. See [Data retention implementation](data-retention-spec.md) for the recorded decision, existing safeguards and remaining operational work.

## PDV-004 — Staff applications, references and screening

Application correction decision — Permit confirmed deletion of unused drafts and leadership cleanup of unused submissions, with uploaded files removed and only a minimal non-answer deletion receipt retained. Protect reference/review/staffing history; use withdrawal for those applications. Withdrawal preserves linked staff and cabin teams and flags leadership to review assignments separately. Removing a reviewed upload removes its bytes, invalidates that evidence review/readiness, and requires reassessment without silently disrupting existing supervision. Applicants cannot remove confidential reference files or staff-provided documents.

Status — Agreed approach, implemented for fictional pilot; real-data screening, full questionnaires and staff-specific retention remain review prerequisites.

Camp Leadership owns application decisions. Use a shorter application, private review, and separate preparation checklist. A pastor's recommendation and an official background check serve different purposes. Record source, reviewer and relevant decision; do not equate an upload or signature with verified suitability. Obtain appropriate safeguarding screening and signed full policies before marking a new applicant ready. Do not collect government ID numbers through the general application; confirm any specific need and restricted retention separately. Minors require guardian information authorization and reviewed parental participation permission. Keep references, health, background evidence and decision notes restricted. The applicant can see only their own answers, status and deliberately public clarification message. Application roles are independent of login permissions.

The existing Add staff member capability remains. Application approval creates inactive staff or explicitly links an existing person without disrupting established assignments. New application roles become assignable after readiness review. Production must attribute decisions to individual authenticated staff rather than the current shared demo role. Expiring bearer links provide save-and-return and a distinct confidential pastor response; protect link delivery and redact secrets from hosting logs before real use. See [Staff applications](staff-applications-spec.md).

Review triggers — Receipt of the complete Cabin Leader/Volunteer questionnaires; introduction of real applicant data, automated reference email, production storage, screening-provider integration, or jurisdiction-specific requirements.

This register records policy, rationale, and review triggers. Keep camper records and signed forms in restricted camp records.

## PDV-001 — Who can authorize registration and how the camp verifies it

**Status:** Agreed for the registration design  
**Policy owner:** Camp Leadership  
**Operational owner:** Camp Registration  
**Specification:** [Registration authorization routes](registration-spec.md#proposed-authorization-routes)

### Decision

- Use the camper’s age when authorization is given. A parent or legal guardian authorizes for a minor. An 18-year-old camper authorizes for themselves. Keep data collection and participation as separate decisions. Ask separately about use of the camper’s image in interviews promoting camp on social media. Either answer permits registration and participation. A missing answer on an older signed form does not grant permission.
- Offer email, WhatsApp, shared-device, and paper routes. Ask the signer to identify themselves and declare their relationship to the camper where applicable. For remote requests, send the link directly to a contact reasonably attributable to the signer.
- Camp Leadership designates pastors and staff who can witness signatures. Record a person who saw the signer give authorization as a witness. Record a person who merely delivered the form as the courier.
- Camp Registration records who gave authorization, when, how, which notice version they saw, and who witnessed or recorded it when applicable. Routine cases can proceed after this documented check. Routine registration requires neither ID uploads nor a second verifier.
- If information conflicts or a custody concern arises, keep authorization pending. Camp Registration follows up through an independently established contact or refers the case to Camp Leadership. Request additional evidence when it would resolve the specific issue.

- For signed paper forms, Camp Registration records how the form arrived and who supplied it when known, along with the staff member who entered it. This provides accountability for routine intake. If the person delivering the form did not witness the signing, record them as the source or courier. A photo or PDF of the signed form and the original’s filing location are optional. Camp Registration and Camp Leadership can access the attachment. Apply the 15-month attachment retention milestone.

### Rationale

Families need a workable option without a personal device, email address, or reliable internet. The camp needs a traceable record of consent and a proportionate way to handle uncertainty about the signer’s authority. [Panama Executive Decree 285 of 2021, Article 18](https://monitoreo.antai.gob.pa/api/submissions/538144/files/111652/download)

### Review triggers

Review if the process regularly leaves families unable to register, staff encounter disputed authorizations the procedure cannot resolve, or applicable privacy requirements change.

## PDV-002 — Church visit permissions and supervision

Status — Agreed operating model for Church visits

Policy owner — Camp Leadership

Operational responsibility — Visiting church group leader, with camp staff coordinating facilities

Specification — [Church visits](church-visits-spec.md#3-church-responsibility-for-permissions-and-supervision)

### Decision

- Visiting churches manage parental participation authorization for their students. Record the group leader's explicit acknowledgment that the church manages the necessary permissions and supervision, including identity, date and time, and the acknowledgment version.
- The church supplies its accompanying adults and determines supervision arrangements. Record responsible adults and room assignments, with housing suggestions and authorized overrides constrained by reserved rooms and usable bed capacity.
- Church leaders manage visitors' medication. Camp collects explicit food allergy, dietary requirement, and accommodation answers for meals and facilities, with details when a need is reported. Visitor rooming preferences are optional. Camp registration retains its medication questions and does not request rooming preferences.
- Use Student, Adult, and Leader as visitor roles. Determine minority from date of birth independently of visitor role.
- Authorization for camp to collect and use visitor information is a separate decision from church-managed participation permission. Confirm the registration notice, the appropriate route for minors' information, access, and retention before using real visitor records.

Pilot implementation assumption — An authorized church representative may provide visitor information after explicitly declaring that the visitor, or the parent or legal guardian for a minor, authorized sharing it with camp. Store the representative's name and declaration. Public registration uses a fictional-data notice and follows the existing local-demo availability setting. Confirm this route and the visitor retention schedule before using real visitor records. A recorded leader acknowledgment is a declaration, with staff recording its source during assisted intake.

### Rationale

These visitors travel as a church ministry team. The church collects travelers' money, organizes the group, and provides its own supervision. The application needs a traceable church responsibility record and accurate facilities planning.

### Review triggers

Review when camp staff assume responsibility for supervising visiting students, a church cannot provide its supervision arrangement, the visit changes into the camp program, or the approved privacy requirements change.

## PDV-003 — Sharing a church visit itinerary and estimated budget

Status — Agreed sharing workflow, implemented for the pilot

Policy owner — Camp Leadership

Specification — [Church visits](church-visits-spec.md)

### Decision

- Camp Leadership explicitly publishes a dated version for the church leader and team. The publishing notice explains that anyone with the resulting link can view the itinerary, aggregate counts, group costs, and suggested traveler allowances.
- Use an unpredictable link for each publication. Include aggregate planning data and team activity notes. Exclude individual visitor records, leader contact details, staff recorder identities, and private change notes.
- Preserve published figures while staff edit the working plan. Record publication, link withdrawal, and link restoration in the planning history. A withdrawn link is available for staff review and is unavailable to public viewers.
- Label incomplete prices and allowance assumptions. Suggested traveler contributions support the church's planning and collection process. The church remains the payer for camp charges.
- Planning Excel downloads use expected attendance only and exclude visitor records, registered counts, contact and health details, staff identities, private change notes, and activity notes. Camp Leadership downloads the working estimate to share with the church leader. The editable spreadsheet can include additional church-managed trip costs; edits remain in that file and do not update camp records.

### Review triggers

Review before adding personal visitor information, named rooming lists, sensitive ministry details, or authenticated leader editing to the shared estimate.


## PDV-004 — Volunteer screening and explicit acknowledgments

Status — Agreed November 17, 2026; implemented in the pilot.

Policy owner — Camp Leadership.

Specification — [Staff applications](staff-applications-spec.md).

Use precise adult safeguarding questions instead of broad questions about ever being arrested, sued or having any problem with the law. Yes requires an explanation or a private leadership conversation request; it does not cause automatic rejection. Under-18 applicants use age-appropriate review. Restrict screening information and internal decisions to leadership and the applicant's own private record as applicable; references and leadership notes remain confidential.

Record three separate explicit acknowledgments with exact text, language, versions and time. These do not create a universal signed-policy upload requirement. Leadership identifies any additional reference, background certificate, full signed policy or training requirement explicitly for the applicant. A reference may be direct online or signed paper. Guardian participation permission applies only to minors. Readiness requires a recorded screening review; changing answers invalidates that review.

This is an application workflow decision, not a determination of Panama's legal screening obligations. Review before production: the camp's approved screening procedure, policy text, individual reviewer attribution, private document handling and staff-specific retention. Revisit if roles, age eligibility or applicable requirements change.


## PDV-005 — Staff availability exceptions

Status — Agreed and implemented November 17, 2026. Policy owner — Camp Leadership.

Staff application week selections declare availability. Normal weekly and cabin assignments use recorded availability. Missing availability does not mean available all season. Camp Leadership may assign outside recorded availability only after confirming the person can serve and recording a reason. Keep that exception separate from changing the person’s seasonal plan; retain the original application answers.

Preserve existing assignments and flag mismatches for review. An availability exception cannot waive qualifications, active status for new assignments, actual-week role age requirements where known, required cabin leadership or capacity rules. Record the availability snapshot, person, week, role, cabin if applicable, reason and accountable leadership recorder. Production requires individual authenticated recorder attribution. See [Staff applications](staff-applications-spec.md).


## PDV-006 — Equipante preparation matches age and duties

Status — Agreed and implemented November 17, 2026. Policy owner — Camp Leadership.

Equipantes are counselors/senior campers, not the cabins’ required adult supervision. Do not assume that an official background certificate, formal child-protection course or separately signed full policy is required for every Equipante. Routine preparation records age-appropriate review, camp orientation and acknowledgment of the actual identified camp rules. Additional certificates, training or signed policies require an explicit camp decision; guardian permission remains applicable to minors. Preserve the required two adult Cabin Leaders for camper cabins.

Record which rules the applicant acknowledged and retain the dated evidence. Updated rules need a new acknowledgment and leadership review. The checklist does not establish Panama legal requirements; the camp must approve its procedure and actual policy documents before production. See [Staff applications](staff-applications-spec.md).


## PDV-007 — Elective camp rules acknowledgment

Status — Agreed and implemented November 18, 2026. Policy owner — Camp Leadership. Revises the rules portion of PDV-006.

Camp Counselor rules acknowledgment is required only when the reviewer explicitly elects it. Election requires a title, revision and readable HTTPS link or camp-uploaded PDF. The applicant acknowledges the exact identified document; the system records date and evidence and reports completion automatically. Remove the redundant leadership acknowledgment checkbox. A separate signed policy remains a distinct elective requirement. New document identities require new acknowledgments. Existing applicants are not silently opted in by legacy fields. Scope and private document authorization are documented in [Staff applications](staff-applications-spec.md).


## PDV-008 — Shared questions for adult Cabin Leader applicants

Status — Agreed and implemented November 19, 2026. Policy owner — Camp Leadership.

Collect the same focused adult screening questions and approximate whole believer-years for Cabin Leaders as for adult Volunteers. No defaults, belief-duration cutoff, automatic rejection or government ID fields. Yes permits a brief explanation or a private leadership conversation. Keep the applicant’s declarations distinct from independently reviewed background screening and confidential references. Restrict internal reviews to leadership, require explicit review before readiness, and invalidate that review when screening answers materially change. Existing Ready staff and assignments remain unchanged. See [Staff applications](staff-applications-spec.md).


## PDV-009 — Camper identification for weekly insurance

Status — Camp-confirmed operational requirement, December 4, 2026; implemented for fictional testing. Counsel should review insurer-sharing and retention terms before real-data use.

Policy owner — Camp Leadership. Operational owner — Camp Registration.

The camp reports that every camper receives insurance for the camp week and that the insurer requires the camper’s government ID or passport number and nationality. This is the stated insurer requirement, not a determination that Panamanian law mandates these fields. Collect both on camper registrations only; do not add them to staff/leader/counselor applications, church visits, special events or camp rentals. This purpose-specific camper decision does not change PDV-004’s exclusion of government ID numbers from general staff applications.

Explain the weekly insurance purpose and intended insurance-provider use in the versioned notice before collecting authorization. Use the existing age-appropriate signer workflow for minors and adults. Collect numbers as text without an uploaded identity document or parent/guardian ID. Keep insurance values separate from operational camper details; limit viewing and corrections to Registration and Leadership. Record who added or corrected a record and why, without duplicating identity numbers in general histories. Do not place the numbers on kitchen, cabin or transportation rosters.

Counsel review — Confirm the insurer’s exact required data and transfer process, notice and authorization wording, applicable retention obligations, any insurer-related exception to the proposed camper retention schedule, and handling of missing documentation. Government ID/passport numbers are identifiers to remove at the identifying-data retention milestone unless a specific approved obligation requires otherwise; include copies, exports and backup expiration in the review. No automatic insurer transmission, insurer export, legal-compliance certification or complete retention automation is introduced by adding these fields.


### PDV-009 supporting legal references and number-versus-image rationale

Added December 4, 2026, after identifying that the earlier implementation entry omitted the legal sources discussed with the camp. The following separates source provisions, the application design rationale, and questions for counsel.

- **Law 81 of March 26, 2019, Article 2(2), finalidad (purpose):** collection needs defined purposes; later uses must be compatible, and retention must not exceed what the purpose needs. **Article 2(3), proporcionalidad (proportionality):** requested information must be relevant, appropriate and limited to the minimum needed for its purpose. [Official ANTAI-hosted Law 81, page 1](https://www.antai.gob.pa/wp-content/uploads/2019/04/Ley-81-de-2019-Proteccion-de-Datos-Personales.pdf#page=1). The earlier conversation linked a September 2019 upload path that could not be reopened; this April 2019 official copy was accessible during this review.
- **Executive Decree 285 of May 28, 2021, Articles 7–8:** elaborates purpose, retention and proportionality. [Official ANTAI-hosted regulation, page 3](https://www.antai.gob.pa/wp-content/uploads/2021/05/Reglamentacio%CC%81n-de-Ley-81-de-Proteccio%CC%81n-de-Datos-Personales.pdf#page=3).
- **ANTAI, Guía para el tratamiento de datos personales de menores de edad:** retain the [official guidance page](https://antai.gob.pa/guia-para-el-tratamiento-de-datos-personales-de-menores-de-edad/) as a reference for the camp lawyer. Its [linked PDF](https://antai.gob.pa/wp-content/uploads/2025/03/Guia-4-1-2.pdf) could not be retrieved during this December 4 review. The earlier discussion attributed the same purpose/minimum-necessary test to this children-specific guide; counsel should check the exact passage and page before relying on that attribution. The Law 81 principles above have a separately verified source.

**Application to the camp — design rationale for counsel to review, not a quotation or a claim of completed legal approval:** parental/guardian authorization addresses the authority to authorize a minor’s data processing; it does not replace the need to justify the purpose and necessity of each item collected. A need for a government ID/passport number does not by itself establish a need to retain an image of the document. If both a number and an image are proposed, document why each is needed, whether inspecting the document without retaining a copy would suffice, which information can be omitted, who receives it, and how long each item must be kept. An insurer’s request is evidence of an operational purpose, not an automatic legal conclusion that every requested item is proportionate.

**Current implementation decision:** collect only the camper’s government ID/passport number and nationality for the stated weekly insurance purpose; no dedicated ID-image upload or ID-image requirement is added. Existing signed-registration-form attachments are separate evidence of authorization, not a request for an identity-document copy. Any future retained ID image requires a separately documented need and counsel review of authorization, access, sharing and retention. This entry adds the omitted rationale and citations; it does not change application behavior.
