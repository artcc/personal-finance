# Application interface

The [web app](../apps/web/src) follows the system light or dark appearance by default, including live system changes. A browser can override it with a fixed light or dark theme under **My account → Preferences → Appearance**. The choice applies immediately and persists across reloads and sign-in. Shared tokens define backgrounds, text, controls, focus, chart series and status colors. Serif page titles establish hierarchy; numeric values use tabular figures. Icons supplement text. Navigation becomes a drawer on narrow screens.

| Screen | Information and actions |
| --- | --- |
| Access and first use | Sign-in, registration and password recovery share a brand panel and a centred form with a task heading and full-width submit button. On phones the panel becomes a compact header. Sign-in links to recovery beside the password field and to registration below the form; both routes link back to sign-in. An empty planning month shows the setup steps and the actions to configure sources for that month. |
| Monthly overview | Show the selected month, net income, fixed expenses, provisions, availability and source destinations. Provide exact values alongside charts. |
| Destinations and history | Group monthly commitments by account and identify nested spaces. Show dated revisions and read-only closed snapshots. |
| Accounts, income and commitments | Search and filter records, show destinations and comparable amounts, and keep edit, revision, archive and safe deletion actions in context. |
| Financing and investments | Display the latest reported value with its date; show unknown explicitly. Keep planning links distinct from reported debt, valuations and actual movements. On narrow screens movement rows carry field labels. |
| Preferences and security | Theme, language, number format and date format are independent browser preferences; currency belongs to the workspace. Language and currency choices are sorted by their visible translated names. Dates can follow the language or use day/month/year, month/day/year or ISO year-month-day. Native input controls use the browser's presentation. Security shows identity, mailbox verification, active sessions and revocation actions. |
| Data transfer | Separate export from file selection, import preview and explicit confirmation. Show validation failures without exposing internal errors. |

Password fields are masked by default. Each has a keyboard-accessible eye button to show or hide only that field without submitting the form.

The sidebar and mobile drawer start with **Monthly plan**, which opens the overview. **Plan setup** groups direct links to Accounts and spaces, Income and Planned payments, in that order. **Financial tracking** groups Financing and Investments. Neither group requires an extra click. **My account** remains separate.

Financial forms distinguish expected income and planned payments (“Pagos previstos” in Spanish) from recorded debt, valuations and transactions. The payment amount label follows the selected frequency; an annual total is distinct from its individual instalments. Destination forms group account and space below the account search and stack them on phones. Financial field hints and validation errors are linked to the corresponding control.

New income defaults to net salary. Saving requires no preview. Recurring income can have an annual receipt month. A saved salary line with a nonzero reserve still shows the reserve. Empty account lists invite the user to add their first account only when the unfiltered workspace has no accounts, including archived ones. Search results and filtered lists use separate wording. Financing uses instalment and outstanding debt labels; investments use planned contribution, valuation and transaction labels.

Overview opens directly. For months with saved snapshots, Versions shows their original details and saved allocations. Old allocation links open the overview. The legacy `/allocation` entry and existing monthly URLs, including `/planning/:month/history`, remain available. The selected period appears once, as a button beneath the title, with the plan state beside it. The button opens a year field and twelve localized month choices. Selecting a month navigates within the current view; dismissing the picker leaves the plan unchanged.

The workspace navigation carries the selected planning month in the URL. Accounts, income, commitments, financing and investments accept `?month=YYYY-MM`; without a selection the server supplies the current month. An income created in the one-off list defaults to one occurrence in the displayed month. Source cards show the applicable revision and identify a later scheduled revision as the edit target. Financial reports and movements still default to the actual planning-zone date.

All workspace month-and-year fields use the same localized month picker, including list filters, effective months and archives. List filters can return to the server's current month. Changing a form's month does not navigate away or submit the form. Changing the effective month of an account or space archive requires a new preview before confirmation.

On Accounts and spaces, Income, Planned payments, Financing and Investments, the name search fills the available toolbar space. The month picker fits its localized selection and shares the adjacent controls' 48 px minimum height. On narrow screens the search takes its own row and the remaining filters wrap below it.

Month labels use the interface language. Calendar dates follow the date preference, while revision creation and closure show local dates and times. Annual instalments use named months and preview the calendar day in the effective year, clamped to month end. The monthly overview determines whether a payment is due. Destination choices indicate scheduled archives and disable dates that cannot cover the required period. Monthly asset charges are labeled with their month; reported balances and valuations retain their own as-of dates.

The “My account” links in the sidebar and mobile drawer are sorted alphabetically by their visible titles in the active interface language. Both menus show the project version below Sign out. Account pages use the same content width and responsive side padding as workspace pages; individual form fields can be narrower.

My account and the profile link retain the selected month for the return to the planner. Following the project name dismisses the mobile drawer. Account space lists use the same month and archived filter as the account list. Source forms flag an end date before the effective month and a one-off start date after it. Asset link pickers use the latest source configuration and exclude sources scheduled for archive.

The interface supports `de-DE`, `en-GB`, `en-US`, `es-ES`, `fr-FR`, `it-IT`, `nl-NL`, `pl-PL`, `pt-PT` and `sv-SE`. US English overrides regional wording and shares other messages with UK English. Automatic selection follows the browser's language preference list, with UK English as the fallback. Preserve user-entered names. Controls must remain keyboard accessible, keep visible focus, and communicate errors, status and unavailable actions without relying on color alone.
