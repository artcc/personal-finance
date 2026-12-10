# Investment Movements and Manual Valuations

Implementation: [investments module](../apps/api/src/modules/investments), particularly the [movement rules](../apps/api/src/modules/investments/domain/movements.ts).

## Instrument

An instrument has a name, optional platform/ticker, kind (fund, pension, cryptocurrency, or other), and accounting mode chosen at creation:

- For cryptocurrency, the existing ticker field is labelled as the CoinMarketCap symbol and accepts a manually entered symbol such as ADA or BTC. It is stored as `ticker`; it is not validated when saved and is sent only by the read-only quote endpoint described in the [market-data specification](market-data.md).
- **Contributions:** explicitly recorded contributions and withdrawals; no inferred unit balance.
- **Units:** explicitly recorded purchases and sales with exact quantities and total paid/received in the workspace currency.

An optional monthly contribution plan links to one investment commitment. Create it atomically or reuse an existing unlinked source. Recording an actual movement does not create another commitment, change a monthly plan, or prove that a planned contribution happened.

The linked contribution shown for a month uses the commitment revision effective for that month, including when a later revision is already scheduled.

The list also shows cumulative scheduled contributions through the end of the selected month using the effective revisions, start/end dates and archive boundary. Monthly payments with a day count when due (clamped to month end); without a day they count on the first active day in the month. Annual plans count their scheduled instalments. Neither estimate includes manual movements or changes recorded capital.

## Movements

- An opening in contributions mode requires an amount and no quantity. An opening in units mode requires a quantity; its amount may be null, in which case reported capital is partial.
- Only one active opening record is allowed. It represents the start of its reported day and must precede the rest of the recorded history.
- Unit purchases and sales require positive quantities. A sale cannot exceed recorded units at its date. Quantities use exact eight-place arithmetic; dates and an operation's original ordering sequence define chronology.
- Contributions/withdrawals record positive workspace-currency amounts. Withdrawals can exceed prior contributions, so cash-flow totals are not treated as cost basis or profit.
- Actual movements and reported valuations/debt cannot be future-dated; future intentions belong in planning sources.
- Corrections append a replacement and retain the original as voided with a reason. Voiding also requires a reason. The resulting complete active history must remain valid; no mutation may leave a later sale without sufficient recorded units.
- Every mutation is user-scoped, version-checked, and transactional with its audit event.

When creating an investment in contributions mode, the user may enter the capital already paid as of today. For a new monthly plan the form can suggest the scheduled total through today; it remains editable. Saving a confirmed amount creates one dated opening position atomically with the instrument and plan. A blank amount creates no movement. Existing investments receive no automatic opening. List and card actions allow recording an additional dated contribution using the same movement workflow as the transaction history.

Corrections retain the original operation's ordering position for same-day balance checks while receiving a new audit sequence and identifier. A partial unique database index permits only one active entry at that position. This ordering checks unit availability; it does not allocate purchase lots or costs to sales.

## Valuations and presentation

Record total value in the workspace currency explicitly with an as-of date. Display the latest saved valuation and its date. If a live crypto quote is shown, keep it separate from that valuation and never overwrite manual valuation history on page load. Warn when subsequent movements may make the saved valuation stale. Do not sum valuations from different dates into an apparently current portfolio balance. See the [crypto market-data contract](market-data.md).

Display recorded inflows, recorded outflows, net recorded cash flow, and (for unit instruments) recorded units. Clearly label partial opening information. Neither net cash flow nor a manual valuation is labeled realized profit. Do not infer missing purchases, sales, contributions, fees, or exchange rates.

For each unit-tracked instrument, `summary.averagePurchasePrice` is the total paid for active purchases divided by their total quantity across the full history. It is a decimal string in major workspace currency units per instrument unit, or `null` without purchases. Round once after division to eight decimal places, extending precision for small nonzero prices until at least four significant digits are available. Omit trailing fractional zeroes. Repeating purchases at the same price does not change their average. Opening positions (even with known capital), sales, voided entries, valuations and plans do not enter either total. Selling the whole position does not erase the historical purchase price.

The list's `totals` cover all matching instruments before pagination, for the selected kind or All. Show the planned contribution for the selected month separately from lifetime recorded inflows, outflows and net cash flow. Use only non-voided movements, mark cash totals as partial if any opening amount is unknown, and never aggregate instrument units or dated valuations.

## Acceptance

- Plans and actual movements remain separate and never double-charge monthly availability.
- Sales/voids/corrections preserve nonnegative chronological unit balances.
- Unknown opening capital does not become an invented purchase or zero cost basis.
- Each user's instruments, movements, valuations, and source links remain private.
- Editing or recording investment data does not modify closed monthly snapshots.

## Implemented surface

- `GET/POST /api/v1/investments` and `GET/PATCH /api/v1/investments/{id}`.
- `POST /api/v1/investments/opening-estimate` returns the monthly schedule total through the current workspace date without writing a movement. `POST /api/v1/investments` accepts optional `openingAmount` only in contributions mode.
- The list accepts an optional `kind` filter before pagination. `availableKinds` contains the distinct kinds in the user's portfolio for the selected month and archive setting, independent of the selected kind, search text and page.
- `GET/POST /api/v1/investments/{id}/entries`, plus explicit `.../entries/{entryId}/correct` and `.../entries/{entryId}/void` actions.
- `GET/POST /api/v1/investments/{id}/valuations` for dated manual reports.
- `GET /api/v1/investments/crypto-quotes?investmentIds=...` returns batched, read-only CoinMarketCap unit quotes for owned crypto investments.
- `/investments` lists the instruments; `/investments/:id` shows movements and valuation history. Tables adapt to stacked labeled records on mobile.
- Kind/platform/ticker are descriptive metadata. Recording mode and an established planning-source link cannot be reinterpreted by a metadata edit. A previously unplanned instrument can acquire one contribution-plan link.
- All quantities and reports reuse exact primitives and the current user's financial write lock. Crypto quote reads use the optional CoinMarketCap provider and never write valuation history. No tax/cost-basis subsystem is added.

Archive from a selected month to hide the instrument and end any linked contribution together. Historical movements and valuations remain readable. Delete only instruments without movements (including voided entries) or valuations. Any linked planned payment remains.
