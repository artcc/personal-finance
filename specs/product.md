# Monthly financial planner

Personal Finance is a self-hosted application for deciding how much cash is available in a month and where to put it. Each registered user has an independent workspace and plans in a single currency.

1. Define accounts and optional spaces as destinations. Enter recurring or one-off income and commitments, including annual bills.
2. Open any month to see net income, fixed monthly costs, the monthly share of annual bills, planned investment and money left after these commitments.
3. Read the amount to set aside in each account or space, derived from the configured destinations. No manual allocation, preparation or closing step is required. Previously saved versions remain available.
4. Record outstanding debt, investment movements and valuations separately when known. A plan neither executes transfers nor establishes actual balances.
5. Record amounts already spent for a month in [Expenses](monthly-expenses.md), with a label and category. They count toward that month's total expenses and reduce the amount still available in the overview.

Users can export their financial records and thumbnails in a ZIP and restore it or an earlier application JSON export. Replacing existing financial data requires explicit confirmation after preview. When the operator configures a CoinMarketCap key, the Investments page loads crypto quotes and displays an estimated total for positions with recorded units, separately from saved manual valuations. The application does not connect to banks, import spreadsheets or track everyday purchases. Operators manage deployment and database backups; an individual user's financial export is not a server backup.
