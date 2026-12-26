# Financial ZIP and JSON portability

The Data page also lets the signed-in user permanently clear their financial workspace. Cancelling leaves it intact. Confirmation removes all financial records, including closed plans and financial events, in one transaction under the workspace write lock. A financial change since the deletion preview requires a fresh confirmation. The user, currency and sessions remain, and the empty workspace can accept an import.

Implementation: [document schema](../apps/api/src/modules/data-portability/application/document.ts) and [export, remapping and transactional import](../apps/api/src/modules/data-portability/infrastructure).

## User workflow

1. Open `/settings/data` and download `personal-finance.zip` for the current user.
2. Select an application-generated ZIP or an earlier JSON export in a workspace with the same currency.
3. Review its compatibility, models, relationships, and record counts.
4. Confirm in the import dialog. In a populated workspace it shows the filename, record count and an explicit warning that the existing financial data, including closed plans and history, will be permanently replaced. Cancel leaves everything intact. A valid zero-record export can clear a populated workspace through the same confirmation.

There is no spreadsheet/CSV import, data merge, credential restore, or public file-hosting step. The sign-in account, currency and sessions are preserved.

## ZIP file layout

The browser packages the API export without changing its financial values. The root `data.json` includes `archiveVersion: 1` alongside the financial `formatVersion: 1`. Account and income source rows use `imageRef` in place of `image`. Each non-null reference is the literal path `assets/<lowercase SHA-256 of PNG bytes>.png`. Identical thumbnails share one file, even across record types. Missing or null images need no asset.

Import checks the ZIP structure, allowed entry names, checksums, asset hashes and references before reconstructing the version-1 JSON document. Missing, unexpected, duplicate and unreferenced files are rejected. The ZIP file, total expanded contents and reconstructed JSON are each limited to 32 MiB. The browser sends the reconstructed document through the same preview and atomic import endpoints as standalone JSON. The API validates the PNG content and all relationships before remapping IDs; the confirmation fingerprint covers the reconstructed document including its images.

## Version-1 document

The exact file schema lives in `apps/api/src/modules/data-portability/application/document.ts`.

- `format`: `personal-finance`.
- `formatVersion`: `1`.
- `exportedAt`: UTC ISO timestamp.
- `currency`: the workspace currency (`EUR`, `USD`, `GBP`, `PLN` or `SEK`). Set the empty destination workspace to that currency before importing. Earlier EUR and USD files remain compatible.
- `moneyEncoding`: `integer-cents-as-strings`.
- `data`: all collection arrays, even when empty. Older version-1 files without `expenses` restore with an empty expenses collection.

Collections: accounts, spaces, income sources/revisions, commitment sources/revisions/installments, recorded expenses, financings/debt reports, investments/entries/valuations, monthly plans/revisions, and financial audit events.

Financial money columns retain their `Cents` suffix and are decimal integer strings. Nested source and monthly snapshots retain their Money objects. Quantities/rates are exact plain decimal strings. Calendar dates use `YYYY-MM-DD`; audit timestamps remain UTC ISO timestamps. No binary floating-point conversion is used for money.

Passwords, credentials, session tokens, CSRF tokens, and authentication tables are excluded by explicit export column selection. User ownership columns are not accepted as import authority.

## Validation and identity

- Require the supported format/version and all collections. Reject unknown fields and implicit schema normalization instead of silently dropping data.
- Validate identifier uniqueness, foreign-key relationships, ownership within the file, source versions, planning links, installment totals, exact income calculations, investment movement history, and stored monthly summaries.
- A one-off income must be active in its month. Revisions cannot move backwards in effective month. A source may refer to a subsequently archived destination only if its applicable period ends before the archive; superseded revisions retain their original references. A space cannot remain available after its parent is archived.
- An original non-opening movement uses its own sequence for same-day ordering. Each corrected movement has at most one direct replacement, which retains that position.
- Closed imported plans must have a closing timestamp and reconciled allocations. The import does not certify the authenticity of a file; it validates its compatibility and financial consistency.
- Match snapshot lines to the exported source, revision ID, version, and original inputs. Check allocation account/space relationships without requiring historical labels to match current names.
- Generate new identifiers for imported rows and rewrite structural relationships, including plan line/override/allocation references. Do not rewrite user-entered names or notes.
- Preserve original financial values, timestamps, historical versions, and void/correction information. Original source fingerprints remain provenance; future plan refreshes compute fresh fingerprints in the destination workspace.
- Validate the complete document before mutation. Under the per-user financial write lock, import into an empty workspace or explicitly clear the reviewed financial workspace and insert all collections in the same transaction. Any failure rolls back the deletion as well as the inserts.
- A fingerprint binds confirmation to the reviewed JSON before compatibility defaults are applied. A legacy file without `expenses` and a current file with `expenses: []` restore the same records but require separate previews. Replacing a populated workspace additionally requires its preview's `replacementToken`, bound to the authenticated user, the financial event version and that fingerprint. A stale confirmation requires a new preview. Requests without the token retain the original empty-workspace-only behavior.
- A nonempty import adds one audit event containing format, source export timestamp, document fingerprint, and counts. Imported historical events retain their recorded dates and remapped references. Restoring an empty export leaves no financial records.

## Endpoints and bounds

- `GET /api/v1/data/export`: authenticated JSON attachment, `Cache-Control: no-store`.
- `POST /api/v1/data/import-preview`: authenticated, same-origin/CSRF-protected validation with counts; `canImport` indicates whether the workspace is empty, otherwise the response includes the replacement token. No writes.
- `POST /api/v1/data/import`: authenticated, same-origin/CSRF-protected atomic import of the reviewed document.

Files are limited to 32 MiB and 50,000 total financial rows. Oversized data is rejected rather than truncated. The import transaction has a bounded 60-second timeout; other financial writes retain their existing timeout. No server-side export files, upload archive, or background worker is created.

## Acceptance criteria

- Export/import round-trip preserves exact amounts and closed-month summaries.
- Authentication data and other users' financial data never appear in an export.
- Imported identities are fresh, private to the destination user, and internally consistent.
- Unknown versions, malformed relationships, altered computed totals, changed previews, and unconfirmed replacements are rejected.
- A failure while inserting a later collection rolls back earlier collections.
- Browser download, file review, confirmation, and resulting account access work on desktop/mobile.

Asset archive months and annual income receipt months are preserved on export and import. Files without these fields retain their original unarchived or monthly behavior.

Other income preserves `kind: "other"` and `netAmount` in revisions and saved plan inputs. Import checks the full net amount against the stored calculation. Existing salary and professional inputs remain unchanged.

Payment categories are optional in version 1. Import preserves the category on each revision and keeps the field absent in older documents, including saved plan inputs.

An expense's optional `date` is a calendar date within its recorded month and cannot be in the future. Import preserves it; missing or null dates remain unknown.

Account and income images travel as separate PNG files in a ZIP or as inline base64 in standalone JSON. Both preserve the exact thumbnails shown by the app. The original upload is not stored. Version-1 documents without an image import with the corresponding default icon. Browser-local interface preferences are outside the financial document.
