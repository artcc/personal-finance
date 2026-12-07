# Monthly overview and saved plans

`GET /api/v1/monthly-plans/overview?month=YYYY-MM` reads the applicable sources without writing a plan. The overview groups positive tax reserves and planned charges by their configured accounts and spaces. It shows spendable income, expense and provision totals; the full income breakdown and scheduled due dates remain available when inspecting a saved revision under Versions. Fixed monthly expenses equal monthly costs plus annual provisions. Annual instalments are never charged twice. Closed months use their saved inputs and overrides. Existing drafts and manually saved allocations are available under Versions; viewing the overview never rewrites them.

The three overview cards reconcile to monthly availability: total income is spendable income after tax reserves, **Total monthly expenses** is monthly costs plus annual provisions plus the month's recorded expenses, and total investment is the month's planned contributions. Monthly availability equals total income minus total monthly expenses minus total investment. An annual payment due in the selected month is not added again.

`weeklyPayments` is null outside the current planning-zone month or when no positive payment is scheduled in the current Monday–Sunday week. Otherwise it includes the planning date, inclusive week bounds, dated payments in chronological order and their exact total. Weeks spanning two months use each month's applicable sources or closed snapshot. Amounts come from the payment schedule, including annual instalments, not planning charges or provisions. The agenda does not change availability, transfers or saved revisions.

The overview's `transfers` list shows one nonzero total per destination, grouped by account ID and optional space ID. Direct account amounts exclude transfers to spaces. Expanding a destination shows only the nonzero monthly costs, annual provisions, planned investment contributions and positive tax reserves included in its total. Each line uses the source title and effective amount for the selected month, including applicable overrides.

For example, a space with a monthly bill of EUR 30 and an annual bill of EUR 240 shows a single EUR 50 transfer in each active month, including the month when the annual bill is due. Bills assigned directly to the parent account or to a different space appear on their own destination rows.

The overview returns `recordedExpenses`, `totalMonthlyExpenses` and `availableAfterExpenses` for the authenticated workspace and month. The latter is `summary.plannedAvailability` minus `recordedExpenses`. The original `fixedExpenses` and plan summary retain their plan-only meanings. The live breakdown includes a recorded-expense category only when positive. For closed months it uses the closed plan and the current recorded expenses for that month; viewing a saved revision still shows its original chart.

The overview also returns `recordedExpenseCategories`: the distinct category identifiers used across all recorded expenses for the month, or an empty array when there are none. This lets the collapsed expense panel name categories before loading any detail pages.

## Saved-plan API compatibility

Generating a month creates one draft per user and month from the applicable income and commitment revisions. Generating it again returns the existing plan. The snapshot retains source identities, inputs, destination labels, calculation policy and input fingerprint. Merely opening a saved month does not refresh it.

## Amounts

| Result | Calculation |
| --- | --- |
| Spendable income | Expected cash − tax reserve |
| Planning charges | Monthly costs + annual provisions + planned investment |
| Planned availability | Spendable income − planning charges |
| Remaining availability | Planned availability − everyday allocations |
| Unallocated cash | Expected cash − all allocations |
| Funding gap | Sum of uncovered amounts for each charge and each income tax reserve; overfunding one line cannot cover another |

Allocations distribute **expected cash**, including the reserved portion. They do not reduce planned availability a second time. Suggested allocations fund charge lines and positive tax reserves at their source destinations. Everyday and remaining allocations have no source line. At most one remaining row can absorb the positive difference between expected cash and fixed allocations; it never becomes negative. Account totals include their spaces and distinguish direct allocations.

## Lifecycle

- Draft edits require the current version. An override changes a charge or an income's cash and reserve for that month only, records a reason, and retains the original inputs. Restoring a line also records a reason.
- A refresh preview lists added, removed and changed lines, incompatible overrides and conflicting allocations. Applying it checks the preview fingerprint and version. Incompatible overrides require explicit discard; allocation conflicts require a reset.
- Closing requires valid destinations and exactly zero unallocated cash. Negative planned availability or a positive funding gap requires explicit acknowledgement. Acknowledgement cannot bypass reconciliation.
- A closed revision is read-only. Reopening requires the current version and a reason and creates a draft revision while preserving the previous closed snapshot. History exposes saved revisions; the trend covers up to six calendar months ending in the selected month.

The plan version continues across revisions. Up to 500 income and charge lines combined and 500 allocation rows are supported. Missing months in a trend are not treated as months with zero availability.

See the [calculation and allocation rules](../apps/api/src/modules/planning/domain/plan.ts) and [lifecycle operations](../apps/api/src/modules/planning/application/planning.service.ts).
