# Financing

Implementation: [financing module](../apps/api/src/modules/financing) and [planning-source links](../apps/api/src/shared/infrastructure/planning-link.ts).

## Scope

- A financing record has a name, optional lender, optional original principal, and one monthly commitment.
- Create the commitment in the same transaction or link an existing, unlinked financing commitment belonging to the same user.
- Display payment configuration from the commitment revision effective in the requested month. Scheduling a later revision does not replace the current month's payment or create a second charge.
- Record remaining debt explicitly as an amount and calendar date. A newer report at the same date supersedes the displayed value without deleting the older report.
- Do not infer payments made, remaining installments, amortization, interest, or debt from elapsed time or the monthly plan.
- Edit payment dates/amounts through the existing commitment editor. Linking fixes the commitment category to financing. Archiving that commitment stops future planning; it does not prove repayment.

## Integrity

All records and links are user-scoped. Compound foreign keys and a unique planning-source link prevent cross-user references and duplicate associations. Metadata changes, balance reports, and linking use the existing per-user financial transaction lock and audit events. Expected versions reject stale edits. Closed monthly snapshots remain unchanged.

## UI

In both list and card views, each financing's Options menu opens its debt-report dialog and linked instalment editor. Show the configured payment, the latest explicitly reported debt and its date, and the original principal separately. Missing debt is unknown, not zero. No amortization wizard or calculated paid-percentage chart is included.

The list's `totals` cover every matching agreement before pagination. Monthly instalments use the selected month's effective charges. Principal and debt sum known amounts only; debt uses each agreement's latest report regardless of the planning month. Each subtotal includes its reporting count, is null if none is known, and includes explicitly reported zeroes.

PostgreSQL aggregates the filtered totals and selects the requested page by name and ID. Only that page's details are loaded, in the same repeatable-read transaction. A page beyond the last one returns no items but retains the filtered totals.

## Acceptance

- Linking or creating a financing source produces one planning charge.
- A user cannot read or link another user's source/financing.
- A linked source cannot change to a non-financing category.
- Reporting debt does not alter payment configuration or closed plans.
- The latest as-of date wins; the report sequence breaks ties on that date.

## Implemented surface

- `GET/POST /api/v1/financings`, `GET/PATCH /api/v1/financings/{id}`.
- `GET/POST /api/v1/financings/{id}/balances` for paginated reports and append-only updates.
- `/financing` is the list and direct entry screen; `/financing/:id` shows reported-debt history.
- Payment creation/linking and metadata use one financial transaction. A unique source association and same-user foreign key protect the link; linked commitments expose `managedKind` and reject incompatible category/frequency edits.
- Names/lenders use the existing 120-character convention. Amounts use the workspace currency. Balance reports carry a monotonic sequence; no balance is inferred when none is reported.

Archive from a selected month to hide the financing and end its linked payment together. Archiving preserves debt reports. Deletion is available without reports; the confirmation explains that the linked planned payment remains.
