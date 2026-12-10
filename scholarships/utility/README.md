# Scholarship code and coupon utility

Creates a new Excel workbook, one JPG coupon per code, one ZIP per organization, and a combined package containing those organization ZIPs. It never edits the source spreadsheet, connects to the camp database, sends email, or creates QR codes.

## Existing scholarships

The local issuance record already contains the 250 children’s codes and 200 youth codes distributed on December 10, 2026. They match the master workbooks in the parent folder. No any-week codes were issued. These are the master batch names:

- `children-2027-initial`
- `youth-2027-initial`

**Back up the whole utility folder, especially `state/issued-codes.json`.** That record preserves all codes and prevents accidental replacement or reuse across batches. The state and generated folders are excluded from Git; a Git commit is not a backup of issued scholarships. Keep master workbooks and registration/payment records as well. Coupon codes and ZIPs should be shared only with their intended recipients.

## Running on this Windows computer

Open PowerShell in this folder. The launcher uses the installed Codex desktop Python and spreadsheet runtimes; it does not install packages or require a paid service. Python needs Pillow and openpyxl, already available in that runtime. Workbook creation uses Codex’s bundled Artifact Tool and formatter. If the runtime moves, set `SCHOLARSHIP_RUNTIME` to its `dependencies` folder. `requirements.txt` lists Python dependencies, but does not supply the Codex workbook runtime.

Check a spreadsheet without creating anything:

```powershell
.\generate.ps1 --profile children-2027 --batch children-2027-initial --check
.\generate.ps1 --profile youth-2027 --batch youth-2027-initial --check
```

Rebuild the existing packages with their exact original codes:

```powershell
.\generate.ps1 --profile children-2027 --batch children-2027-initial
.\generate.ps1 --profile youth-2027 --batch youth-2027-initial
```

Find the results in `generated/<batch name>/`. Open `Coupon preview.jpg` to inspect the layout and `Organization downloads.html` for organization downloads. The workbook contains `Scholarship codes` and `Allocation summary` sheets. The combined `All organization ZIPs.zip` is for your convenience: extract it, then send only the appropriate organization ZIP to each recipient.

## Issuing additional scholarships

Make a separate input workbook containing **only the extra allocations**. Quantity means the number of NEW scholarships to issue, not the organization’s cumulative allocation. Use the same sheet name and column arrangement as the chosen profile. Then choose a new, meaningful batch name:

```powershell
.\generate.ps1 --profile youth-2027 --batch youth-2027-extra-01 --input "C:\path\Additional Youth.xlsx" --check
.\generate.ps1 --profile youth-2027 --batch youth-2027-extra-01 --input "C:\path\Additional Youth.xlsx" --additional
```

`--additional` explicitly authorizes another allocation for an organization/week already issued. A new batch without this flag refuses overlapping organization/week allocations. Running the same batch again always reuses its codes. Changing a saved batch’s quantity, payment amount, dates, organization, or week is rejected; correct issued terms through an explicit future amendment/import process rather than silently replacing them.

Input columns currently are A organization/group, B quantity, C amount each family PAYS in dollars, D expiration, E camp week. The youth workbook’s descriptive sixth column is ignored. Blank rows and `Total` rows are skipped. Headers can be recognized at the top. Other malformed rows, formulas in data fields, duplicate organization rows, unknown weeks, negative amounts and fractional quantities are rejected. Zero family payment is allowed. Dates accept real Excel dates, ISO dates or Spanish dates such as `26/Dic/2026`.

## Changing a graphic or adding a camp week

`config.json` stores named profiles, input paths/sheet/column mapping, explicit camp-week dates and Spanish/English labels, graphic paths, expected image dimensions, and the four text boxes (week, code, amount, expiration).

1. Save a new background in `templates/` under a new filename. Keep the previous artwork.
2. Copy the relevant profile to a new name. Update its template, dimensions, input path and week mappings. Dates include the full year; an unrecognized week is never guessed.
3. Set the four `fields` boxes as `[left, top, right, bottom]` pixel coordinates, font sizes and colors. Text automatically shrinks to fit, and generation fails if it still cannot fit.
4. Generate into a new output folder and inspect the preview before distributing. A changed graphic/layout cannot overwrite an existing output folder.

To redraw an existing batch with an updated layout, retain the profile name and batch terms, update its template/layout, and specify a new `--output-dir`. Codes remain unchanged. To issue NEW scholarships for a new camp week, use a new batch name and the appropriate configured profile. Any-week scholarships are not supported by these two fixed-week profiles; they need an explicit future design and pricing decision.

## Reliability and recovery

Codes are generated once with cryptographic randomness in the camp app’s accepted eight-character format. The issuance record checks for duplicates across all saved batches. Allocation IDs, numeric family payments and real dates are preserved in exports for the later importer. The amount is NOT a discount. No production import or redemption automation is included here.

The utility records new codes before building files. If an export fails, rerun the SAME batch; it recovers the same codes. `state/issuance.lock` prevents simultaneous issuance. After a crash, confirm no run remains active before removing a stale lock. If the master record is missing, the utility stops and requires restoration from backup; it will not silently start a new registry.

Each run verifies workbook quantities and values, coupon counts, archive integrity and unchanged input. `batch.json` retains the issued terms; `manifest.json` records artwork/layout and archive hashes. Never edit either to invent or replace codes. Earlier output directories should be kept as distribution records.

## Tests

Run `test_utility.py` with the Codex Python runtime. Tests use fictional allocations and temporary files; they do not issue real codes or change the master record. They cover repeated runs, changed terms, explicit additional issuance, duplicate rejection, amounts, dates and preservation of the original 450 codes.

## Agreed future application UI

The owner authorized the application integration on December 10, 2026. It is not implemented by this offline utility:

- Camp week setup selects a named scholarship coupon template. Templates may carry a children/youth or age-group label, but assignment to a camp week is explicit rather than inferred only from age.
- Scholarships provides template upload, four-field positioning, preview, and template versions.
- Each scholarship batch provides Generate coupons and organization ZIP downloads using the batch’s existing codes.
- Historical batches retain their template version and issued terms. Explicit regeneration with a newer design creates a separate output/version rather than silently changing prior coupons.
- Later import must preserve these exact externally issued codes, the family-pay amount, expiry and week, then link imported registrations and payment records. No second issuance of the same allocations.
