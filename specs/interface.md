# Application interface

The [web app](../apps/web/src) uses the system light or dark appearance automatically. Shared tokens define backgrounds, text, controls, focus, chart series and status colors. Serif page titles establish hierarchy; numeric values use tabular figures. Icons supplement text. Navigation becomes a drawer on narrow screens.

| Screen | Information and actions |
| --- | --- |
| Access and first use | Sign-in, registration and password recovery share a brand panel and a centred form with a task heading and full-width submit button. On phones the panel becomes a compact header. Sign-in links to recovery beside the password field and to registration below the form; both routes link back to sign-in. An empty planning month shows the setup steps and the actions to configure sources or prepare the month. |
| Monthly overview | Show the selected month, draft/closed state, availability and allocation before charts and source detail. Distinguish a shortfall from an unallocated amount. Provide exact values alongside charts. |
| Allocation and history | Group saved allocations by account and identify nested spaces. Distinguish pending edits from saved amounts. Show dated revisions and read-only closed snapshots. |
| Accounts, income and commitments | Search and filter records, show destinations and comparable amounts, and keep edit, revision, archive and preview actions in context. |
| Financing and investments | Display the latest reported value with its date; show unknown explicitly. Keep planning links distinct from reported debt, valuations and actual movements. On narrow screens movement rows carry field labels. |
| Preferences and security | Language and number format are independent browser preferences. Workspace currency is a financial setting. Show identity, mailbox verification, active sessions and revocation actions. |
| Data transfer | Separate export from file selection, import preview and explicit confirmation. Show validation failures without exposing internal errors. |

Password fields are masked by default. Each has a keyboard-accessible eye button to show or hide only that field without submitting the form.

Use English (`en-GB`) and Spanish (`es-ES`) resources for visible copy and accessible names. Automatic language selection uses supported browser languages with English fallback. Preserve user-entered names. Controls must remain keyboard accessible, keep visible focus, and communicate errors, status and unavailable actions without relying on color alone.
