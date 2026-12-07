# Monthly expenses

**Plan setup → Expenses** records actual spending for the monthly overview.

## What an expense represents

An expense records money the user has already spent in the selected month. For example, after spending EUR 80 on fuel on 7 March, the user can record Fuel for EUR 80 on that date. The amount can cover several purchases under the same label; no receipts or itemised purchase history are required. The section total is the sum of the expenses the user has recorded for that month.

- Each entry belongs to one workspace and one planning month (`YYYY-MM`). Opening another month shows only that month's entries. A new month starts empty; nothing repeats or carries forward automatically.
- Users can browse future months but can record spending only in the current planning-zone month or earlier.
- The form requires a free-text label, one expense category and a positive amount in the workspace currency, stored in exact minor units under the [money rules](architecture.md#money-and-calendar). Labels must be nonblank Unicode text without a null character or unpaired surrogate, including on restore. Reject unknown or missing categories and invalid amounts. No account or space is required.
- New web entries require a calendar date in the selected month, no later than today in the planning time zone. The default is today for the current month. In an earlier month the form suggests the same day number, clamped to month end. Editing starts with the stored date and can correct it within the original month. Earlier undated records stay undated unless explicitly dated.
- A user can add, edit and delete entries. Using the same label or category in another month creates no relationship between the entries.

## Expense categories

The catalogue has 15 choices, including Other. For example, an entry labelled “March supermarket shops” can use Groceries. Multiple entries may share a category. Reclassifying an entry does not change the month's total.

| Category | Icon |
| --- | --- |
| Clothing and footwear | T-shirt |
| Education | Graduation cap |
| Fuel | Fuel pump |
| Gifts | Wrapped present |
| Groceries | Shopping basket |
| Health and pharmacy | Medical cross |
| Home and household | House |
| Leisure and culture | Admission ticket |
| Other | Tag |
| Personal care | Comb |
| Pets | Paw print |
| Restaurants and cafés | Fork and knife |
| Transport | Car |
| Travel | Suitcase |
| Vehicle maintenance | Spanner |

Use the shared category selector pattern and icon component. Show the icon alongside the translated category name in the form and in both list and card views. Sort choices by their translated labels in the active locale; store a stable identifier independent of the label and icon. Reuse existing icons where they match and draw missing ones in the same style.

## Section behaviour

Add **Expenses** (“Gastos”) under **Plan setup** in the sidebar and mobile drawer. Sort all links within the group alphabetically by their visible translated labels using the active interface locale. Apply the same order on desktop and mobile, and update it when the language changes. Preserve the selected planning month on navigation and reload; when none is selected, use the workspace's current planning month.

Show the month picker, an **Add expense** action, the entries ordered by spending date from newest to oldest, and the month's total recorded expenses. Undated entries come last. For equal dates (including unknown dates), sort by name and then ID ascending before pagination. The form identifies the month of spending and asks for the **Amount spent**. Each entry shows its label and amount spent, with edit and delete actions. Deletion requires confirmation identifying the entry and month. An empty month shows a zero total and invites the user to add the first expense; a loading or failed request must not appear as an empty month.

### Design and component reuse

The add and edit forms stack name, category, amount and spending date at equal width. The category label aligns with the other labels; the selected icon sits inside the control beside its translated value. Rows and cards show known dates using the user's date preference.

Use [Income and Payments](../apps/web/src/features/finance/sources-page.tsx) as the screen reference and follow the [application interface](interface.md) for spacing, typography, focus and narrow-screen layout. Reuse the shared month picker, list/card selector and its saved workspace view preference, section totals, record actions menu, form fields, dialogs and feedback components. Show only actions applicable to a monthly expense: edit and delete. Use the existing localized money formatting and semantic theme tokens.

For visual acceptance, switch Payments to cards and open Expenses: the month and layout should carry over. On a phone, the amount and options for each expense must remain readable and reachable without horizontal scrolling. Changing layout must leave the entries and total unchanged.

## Acceptance example

| Action | Expected result |
| --- | --- |
| Record EUR 320 already spent on groceries and EUR 80 on fuel in March. | March shows two entries and EUR 400 in recorded expenses. |
| Open April for the first time. | April has no entries and totals EUR 0. |
| Record EUR 275 spent on groceries in April. Then correct March's groceries amount to EUR 350. | March totals EUR 430; April still totals EUR 275. |
| Delete March's Fuel after confirmation. | March totals EUR 350. April is unchanged. |

Each month's expenses increase its live **Total monthly expenses** and decrease its **Available this month** by the same amount. In the example, deleting March's fuel reduces March's total by EUR 80 and restores EUR 80 of availability; April is unchanged. Recorded expenses have their own legend entry and chart series. They do not generate transfers, payment schedules or changes to saved plan versions.

## Workspace data

The **Recorded expenses for the month** panel in the monthly overview lists these same entries for the selected month.

`GET /api/v1/expenses?month=YYYY-MM` returns an ordered page and the full month's `totalSpent`. `POST /api/v1/expenses` records spending; `PATCH` and `DELETE /api/v1/expenses/{id}` require the observed `expectedVersion`. All writes add an audit event in the same transaction.

Entries follow the existing workspace ownership, stale-edit and financial data portability rules. Export and restore preserve month, date when known, label, category identifier and exact amount. Older exports without expenses restore with none. HTTP and MCP clients may omit `date` (`YYYY-MM-DD`): a create then records only the month; an edit preserves the existing date. Workspace clearing also clears expenses.
