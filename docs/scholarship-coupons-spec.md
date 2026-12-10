# Scholarship coupon templates and batch packages

Status: implemented for the fictional prototype. Externally issued children/youth spreadsheets and their 450 real distribution codes remain separate; this feature does not import or reissue them.

## Staff workflow

- Scholarships links to Manage coupon templates. Leadership uploads a blank PNG/JPG, names the design and optional age-group label, selects a starting children/youth layout, adjusts four pixel-based text boxes, and previews fictional values before saving. Uploads are limited to 6 MB, 400–2000 pixels per side and 4 million decoded pixels. SVG and animated uploads are rejected. Decoded images are re-encoded as PNG to discard supplied metadata.
- Each template save creates an immutable version. An existing family can receive a new version without changing earlier artwork. Retire/restore controls availability for future generation; there is no destructive removal of referenced images.
- Week setup has a separate Scholarship coupon template selector and save action. Assignment is explicit, not inferred from camper ages. A comparison against the previously selected ID detects competing edits. New weeks can select their template after creation. New versions do not silently change week selections.
- Each scholarship batch has Generate coupons, a visible pending state, explicit failure messages and saved ZIP downloads. Registration and Leadership can generate and download; Leadership alone manages templates and week selection. Any-week batches explicitly choose a template and say Any week / Cualquier semana; differing family payments say Varies by week / Según la semana. No real any-week allocations were imported or seeded.
- Generation uses the existing unused, unexpired codes, current camp dates, recorded batch expiration and issued fee snapshot. For legacy batches without a fee snapshot it uses the week’s configured fee; missing fees/dates require correction. The family amount is max(0, issued fee minus code value), not the discount. No new scholarship codes are issued or redeemed by this operation.
- Each organization batch produces one JPG per available code inside one ZIP. No QR code or registration URL is added. Staff download the ZIP and attach it manually to the existing organization email. Existing artwork’s blank QR box remains unchanged.

## Versions, permissions and persistence

Migration 050 adds immutable template images/layouts and coupon packages, plus the camp-week template reference. A package retains its template version, codes, family amounts, dates, expiration, language, staff attribution and original ZIP bytes. Repeated generation of the same snapshot returns the existing package; a changed source creates another package. Saved packages remain downloadable after a template is retired or codes expire or are redeemed. The UI explains that historical coupons may contain codes which have since been used. Previously downloaded coupons do not promise current redemption availability; registration continues to enforce the existing rules.

All image/package routes require Registration or Leadership. Management writes require Leadership, POST and the same origin. Private no-store/noindex/nosniff headers apply to downloads. User-controlled text is escaped before rendering. File size, decoded dimensions, layout bounds, font sizes, colors and total package size are bounded. Package creation runs under a batch lock and unique batch/fingerprint constraint to avoid duplicate stored packages from retries. No public download links, automatic email attachments, remote image fetches or executable SVG uploads are introduced.

Local demo upgrades apply migration 050 on restart. Hosted PostgreSQL must apply it after 049 before deployment. Node requires the explicitly declared sharp and jszip dependencies; rendering runs server-side on Azure without the standalone utility’s Python/Codex dependencies. No deployment is performed by this change.

Coupon text uses bundled Noto Sans Bold in both browser preview and server rendering, with its SIL Open Font License in `public/fonts/NotoSans-LICENSE.txt`. Source: https://github.com/notofonts/noto-fonts/tree/main/hinted/ttf/NotoSans. No system-installed font or paid font service is required.

## Verification

Use isolated PGlite and fictional inputs. Verify layout/image validation, zero and differing any-week payments, role/origin restrictions, upload versioning, stale week edits, immutable previous archives, issuance-time pricing, duplicate generation retries, unchanged scholarship code count/redemption, expiration and retired-template handling. Browser-check template preview/upload, week selection, generation and download guidance in both languages and at mobile widths.

Hosted origin validation: configure `PDV_PUBLIC_ORIGINS` as a comma-separated list of exact approved HTTPS origins (no paths or trailing slashes). Coupon POSTs validate against that list because Next.js can construct its request URL from the internal listening address behind Azure. Without the setting, local development requires an exact match to the request URL origin, including scheme and port. Missing/malformed origins, malformed configuration, unapproved sites and caller-supplied forwarded-host values do not grant access. Role checks remain independent. See [Azure host-name preservation](https://learn.microsoft.com/en-us/azure/architecture/best-practices/host-name-preservation).
