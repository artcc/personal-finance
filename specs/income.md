# Income sources

An income source belongs to one user and has a name, destination, a monthly, annual or one-off schedule and effective-dated definitions. A definition has an effective month, a start date and an optional inclusive end date. A one-off definition must be active in its effective month. A monthly source active for part of a month contributes its full configured amount; there is no daily proration.

| Input | Expected cash | Tax reserve | Spendable income |
| --- | --- | --- | --- |
| Salary | Entered net salary | Zero | Net salary |
| Professional | Base + VAT − withholding − commission | VAT | Expected cash − VAT |
| Other | Entered net amount | Zero | Net amount |

Other income (`kind: "other"`) requires `netAmount` in the workspace currency, for example a refund of EUR 125.37 (`minorUnits: "12537"`). It supports all three frequencies. Set `netSalary`, `base`, `hourlyRate` and `hours` to null, set the three rates to zero and omit salary terms. The calculated base, expected cash and spendable income all equal the net amount. Salary and professional definitions must omit `netAmount`.

Salary does not accept a professional base, hours, hourly rate or nonzero tax/commission rates. Professional income accepts either a fixed base or hourly rate × hours. For hourly input, round the product to cents first. Calculate VAT, withholding and commission separately on that base, rounding each to cents. Reject a negative expected receipt; spendable income can be negative.

A salary revision may include a fixed gross annual salary and an optional maximum annual bonus rate (0–100% of that fixed amount). The rate requires a fixed salary. The editor shows the maximum bonus rounded to cents and the fixed salary plus that bonus as a separate read-only maximum, regardless of payment frequency. Without a rate the maximum equals the fixed salary. These figures are informational: only the entered net salary affects cash, spendable income and monthly totals. Existing revisions and exports without salary terms remain valid.

Previewing a definition uses the same [calculation](../apps/api/src/modules/income/domain/income.ts) as saving it. Revisions and archives are version-checked. A new definition affects selection for applicable months; it does not change a generated snapshot without an explicit draft refresh.

For example, a base of EUR 1,000 with 21% VAT, 15% withholding and 10% commission yields EUR 960 expected cash, of which EUR 210 is reserved and EUR 750 spendable. The monthly overview shows the EUR 210 tax reserve at its destination.

Recurring and one-off entries have separate lists. Recurring definitions with `annualReceiptMonth` (1–12) count only in that calendar month each year; without it they count monthly. The one-off endpoint rejects an annual receipt month. A one-off cannot be moved to another month by revising it. A revision cannot precede the latest effective month; a correction in the same month appends a higher version. Historical definitions remain available.

Source responses include `latestEffectiveFromMonth` so callers can distinguish the version shown for a month from the latest editable configuration.

In both list and card views, salaries with a configured gross amount show the maximum gross annual pay below the net amount. If a bonus rate was entered, they also show the included maximum annual bonus and its percentage of fixed salary. Both figures come from the displayed revision.

Both lists show one **Total income** figure: `totals.spendableIncome` sums each matching source's effective, already rounded spendable income for the selected month before pagination. Inactive sources contribute zero and negative amounts retain their sign.

An optional image identifies an income source in list and card views; without one, both show the income icon. Accounts and incomes share the same heading: the emblem is vertically centered beside the title and description. The income status appears below the heading, with a 16 px gap in list view. Recurring and one-off incomes use the same upload, preview, replacement, removal and size limits as [accounts](accounts.md). Create and revision requests accept `image` alongside `input`: omitting it keeps the current image, and `null` removes it. The image is current source metadata, stored once and excluded from financial definitions, calculations and plan snapshots.
