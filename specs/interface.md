# Application interface

The [web app](../apps/web/src) follows the system light or dark appearance by default, including live system changes. A browser can override it with a fixed light or dark theme under **My account → Preferences → Appearance**. The choice applies immediately and persists across reloads and sign-in. Shared tokens define backgrounds, text, controls, focus, chart series and status colors. Serif page titles establish hierarchy; numeric values use tabular figures. Icons supplement text. Navigation becomes a drawer on narrow screens.

| Screen | Information and actions |
| --- | --- |
| Access and first use | Sign-in, registration and password recovery share a brand panel and a centred form with a task heading and full-width submit button. On phones the panel becomes a compact header. Sign-in links to recovery beside the password field and to registration below the form; both routes link back to sign-in. An empty planning month shows the setup steps and the actions to configure sources or prepare the month. |
| Monthly overview | Show the selected month, draft/closed state, availability and allocation before charts and source detail. Distinguish a shortfall from an unallocated amount. Provide exact values alongside charts. |
| Allocation and history | Group saved allocations by account and identify nested spaces. Distinguish pending edits from saved amounts. Show dated revisions and read-only closed snapshots. |
| Accounts, income and commitments | Search and filter records, show destinations and comparable amounts, and keep edit, revision, archive and preview actions in context. |
| Financing and investments | Display the latest reported value with its date; show unknown explicitly. Keep planning links distinct from reported debt, valuations and actual movements. On narrow screens movement rows carry field labels. |
| Preferences and security | Theme, language, number format and date format are independent browser preferences; currency belongs to the workspace. Language and currency choices are sorted by their visible translated names. Dates can follow the language or use day/month/year, month/day/year or ISO year-month-day. Native input controls use the browser's presentation. Security shows identity, mailbox verification, active sessions and revocation actions. |
| Data transfer | Separate export from file selection, import preview and explicit confirmation. Show validation failures without exposing internal errors. |

Password fields are masked by default. Each has a keyboard-accessible eye button to show or hide only that field without submitting the form.

Overview, allocation and history show the selected period once, as a button beneath the title, with the plan state beside it. The button opens a year field and twelve localized month choices. Selecting a month navigates within the current view; dismissing the picker leaves the plan unchanged.

The workspace navigation carries the selected planning month in the URL. Accounts, income, commitments, financing and investments accept `?month=YYYY-MM`; without a selection the server supplies the current month. An income created in the one-off list defaults to one occurrence in the displayed month. Source cards show the applicable revision and identify a later scheduled revision as the edit target. Financial reports and movements still default to the actual planning-zone date.

Month labels use the interface language. Calendar dates follow the date preference, while revision creation and closure show local dates and times. Annual instalments use named months and preview the calendar day in the preview year, clamped to month end. The server preview determines whether a payment is due. Destination choices indicate scheduled archives and disable dates that cannot cover the required period. Monthly asset charges are labeled with their month; reported balances and valuations retain their own as-of dates.

The “My account” links in the sidebar and mobile drawer are sorted alphabetically by their visible titles in the active interface language. Both menus show the project version below Sign out. Account pages use the same content width and responsive side padding as workspace pages; individual form fields can be narrower.

The interface supports `de-DE`, `en-GB`, `en-US`, `es-ES`, `fr-FR`, `it-IT`, `nl-NL`, `pl-PL`, `pt-PT` and `sv-SE`. US English overrides regional wording and shares other messages with UK English. Automatic selection follows the browser's language preference list, with UK English as the fallback. Preserve user-entered names. Controls must remain keyboard accessible, keep visible focus, and communicate errors, status and unavailable actions without relying on color alone.
