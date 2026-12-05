# Commitments and payment schedules

A commitment has a name, destination, category, frequency, amount and effective period. Financial kinds are fixed, subscription, professional, shared, financing and investment. Definitions are versioned; monthly projections use the applicable revision. Archiving ends future inclusion from the archive month and preserves historical snapshots.

| Frequency | Planning charge in an active month | Due payments |
| --- | --- | --- |
| Monthly | Full configured amount, without daily proration | Optional due day 1–31; no installment list |
| Annual | Annual cents divided by 12, with one extra cent in each of the earliest calendar months until the remainder is exhausted | Up to 24 month/day/amount installments totaling the annual amount; at least one for a positive amount |

An inactive month has no charge or due payments. Days exceeding the month's length fall on its last day. A due date outside the inclusive start/end dates is omitted. For a partial year the provision follows the same calendar-month formula; skipped months are not redistributed. Due payments are scheduling information and are never charged again on top of the monthly provision.

Financing payments and planned investment contributions may be linked to specialized records. A linked monthly source cannot be repurposed as a different category or frequency. See the [projection rules](../apps/api/src/modules/commitments/domain/commitment.ts), [financing](financing.md) and [investments](investments.md).

Revisions may start in the same effective month as the latest revision or a later one. At a given month the latest applicable version wins. For example, an annual amount of EUR 100.00 active all year provisions EUR 8.34 in January–April and EUR 8.33 in May–December, independently of when the installments fall due.

Commitment records include `latestEffectiveFromMonth` alongside the revision used for the requested month. Editing targets the latest configuration.

`accountName` and nullable `spaceName` are the current names of the destinations referenced by the displayed revision. They are read-only presentation fields, separate from the stored definition.

Payments can be saved directly without a forecast preview. As for income, deleting a source is blocked by multiple revisions or a saved plan that references it; linked payments also require their asset link to be removed first.

The list's `totals` cover the full filtered result. Monthly shows the sum of effective monthly payments. Annual shows the configured annual amounts of matching rows and, separately, their effective provision for the selected month. All shows monthly payments, annual provisions and their combined monthly charge. Scheduled instalments and full annual amounts are not added to that charge.

`categoryBreakdown` covers all matching pages and ignores only the category filter. Its `total` and per-category `amount` use configured amounts in Annual and effective monthly charges in Monthly and All. Each category also includes its `monthlyProvision` from annual payments. Records without a category belong to Other. Only categories with matching records are returned; an inactive record may contribute zero. The list count and `totals` still respect the selected category.

A revision can also carry a descriptive category: housing, utilities, groceries, transport, health, insurance, taxes, subscriptions, savings, school, loans and financing, technology and electronics, phone and internet, vehicle and maintenance, or other. It is independent of the financial kind and does not affect calculations or asset links. Older definitions without `category` display and filter as Other without rewriting history or changing exported snapshots. `GET /api/v1/commitments` accepts optional `frequency` and `category` filters on the displayed revision before pagination. Amount ordering in the annual view uses the configured annual total. Calls without frequency retain their previous behavior.
