# Changelog

All notable changes to this project are documented here, following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.5] - 2026-12-26

### Added

- Choose **Other income** for a one-off, monthly or annual receipt such as a refund. The full net amount counts towards available income in each applicable month. You can filter both income lists by this type and manage it through MCP. Restoring exports containing other income requires version 0.2.5 or later.

### Changed

- After you create an income, the list switches to the saved frequency so you can see one-off entries added from the recurring list and vice versa.
- Updated application and development dependencies. Native development now requires Node.js 26.15.1 or newer within 26.x and pnpm 12.30.1. CI and Docker builds use the same versions.

## [0.2.0] - 2026-12-10

### Added

- Integrations reports whether the API server has a CoinMarketCap API key configured. The optional key is supplied through the operator's environment and is never returned to the browser.
- The Investments API exposes a session-scoped, batched endpoint for CoinMarketCap crypto unit quotes. It does not write or replace manual valuations.
- With CoinMarketCap configured, the Investments list loads batched crypto quotes, shows current estimates for positions with recorded units and offers refresh actions. Manual valuations remain the fallback and history.

### Changed

- The local development launcher now loads the PostgreSQL password and optional CoinMarketCap API key from macOS Keychain, falling back to shell environment values.
- Browser detection selects `en-GB` only when no supported locale matches; missing interface keys no longer silently fall back to English.
- Crypto investments label the existing ticker field as the CoinMarketCap symbol and provide ADA/BTC examples in every supported locale.

## [0.1.35] - 2026-12-08

### Changed

- The project website introduces the Monthly overview through its actual sections, explaining recorded spending and planned transfers without a simulated dashboard.

## [0.1.30] - 2026-12-07

### Changed

- The monthly breakdown uses a shorter label for annual payment provisions in every interface language.

## [0.1.25] - 2026-12-07

### Added

- Unit-tracked investments show the average price paid per unit across recorded purchases. Purchase and sale forms label the transaction date explicitly.

### Changed

- **Record valuation** is now in the investment's **Options** menu in the list, cards and movement history.
- Financing lists and cards now offer **Record outstanding debt** and **Edit instalment** in each financing's **Options** menu.
- All investment types now keep **Edit planned contribution** and **Add contribution** in their **Options** menu.

### Fixed

- The loading ring now spins while the app is loading and stays still when reduced motion is enabled.

## [0.1.20] - 2026-12-07

### Added

- **Plan setup → Expenses** records actual spending by date and category, with independent monthly totals, editing and deletion. The spending date defaults to today in the current month and can be corrected later. Earlier records keep their month without an inferred day. Recorded spending increases total monthly expenses, reduces monthly availability, and appears in the breakdown chart and legend. Financial exports and personal MCP access include expenses.

### Changed

- The monthly overview now includes an expandable **Recorded expenses for the month** panel above transfers. It previews up to two categories and the full month's total; expanding it shows the itemised detail.
- The monthly breakdown now defaults to a pie chart instead of a ring chart.
- Workspace navigation links within Plan setup and Financial tracking follow the alphabetical order of their translated labels.
- The [personal MCP access guide](specs/integrations.md) explains how the API authenticates tool calls, enforces permissions and returns results or errors.
- Expenses are listed by spending date, newest first, with undated entries last.

### Fixed

- The breakdown legend rounds income shares in the same way as the overview cards, including for large amounts close to a rounding boundary.
- Restoring an older export without an expenses collection requires confirmation for that exact document.

## [0.1.15] - 2026-12-07

### Added

- A skippable seven-page welcome guide introduces monthly planning and optional MCP access after registration and each new sign-in.
- My account → Integrations connects compatible MCP clients to your financial workspace with a revocable personal token and includes setup examples for OpenCode, Codex and Claude Code (Anthropic). Choose read-only access or allow financial changes. Existing accounts start with access disabled.

## [0.1.10] - 2026-12-06

### Added

- My account → Profile lets you update your display name and add, replace or remove a private profile photo. The header avatar opens Profile. Security retains email verification, session management and account deletion.

### Changed

- The app, favicon and project website now share a stacked-coin logo with an equals sign.

### Fixed

- Opening sign-in or registration with an existing session no longer flashes the access page. The initial session check shows a loading indicator and label centred in the viewport. A failed background session check offers a retry without closing the workspace or discarding open forms.
- Session restoration, the monthly overview, lists and dialogs share one centred loading indicator, including when several sections load at once. The monthly overview keeps its heading visible, and links to a specific month skip the current-month lookup.

## [0.1.5] - 2026-12-06

### Added

- Choose pound sterling (GBP), Polish złoty (PLN) or Swedish krona (SEK) as the workspace currency alongside EUR and USD, before entering or restoring financial data.
- Salary entries can record a fixed gross annual salary and an optional maximum bonus percentage. List and card views show the maximum gross annual pay and its bonus component below net pay. Only net pay counts towards the monthly plan.

### Changed

- On narrow screens the top bar keeps the menu and profile within reach while scrolling. The navigation menu slides in and out unless reduced motion is enabled, and the page behind it stays in place until the menu closes.
- In the Financing and Investments lists on narrow screens, the latest reported debt or valuation now fills the row between the record details and its actions.

## [0.1.1] - 2026-12-05

### Added

- The current monthly overview shows this week's scheduled payments above availability. Expand the banner to see dates and amounts, including instalments due across a month boundary, without deducting them again.
- Monthly expenses and planned investment show their share of spendable income. The investment percentage appears only when a contribution is planned.
- Expand the category breakdown in Payments to compare amounts and their shares, then select a category to inspect its payments without losing the comparison.
- Five new payment categories: School, Loans and financing, Technology and electronics, Phone and internet, and Vehicle and maintenance.

### Changed

- Month pickers and annual receipt and instalment month dropdowns show January through December in calendar order in every language.

## [0.1.0] - 2026-12-05

### Added

- Income, Financing, Payments and Investments show totals for all matching records above the list or cards. See how much income is available after tax reserves, compare monthly and annual payments without double counting, check how many financings have reported debt, and switch between an investment type and the whole portfolio.

### Fixed

- When archiving or deleting the last record on a page, the list returns to the last available page instead of showing an empty page while other records remain.

## [0.0.13] - 2026-12-05

### Added

- Contributions-mode investments can start with a confirmed opening amount and accept manual contributions directly from the list. A monthly plan can suggest the opening amount; cumulative planned contributions are shown separately from recorded capital.

### Changed

- Expand a monthly transfer to see the payments, annual provisions, investment contributions and tax reserves behind its total, sorted by title in the interface language.
- Switch the monthly breakdown between a ring and horizontal bars. Hover to identify a category and see its amount, or read the amounts and shares in the legend sorted by translated category name.
- Label each transfer destination as an account or a space. The overview's shortcuts include financing and investments and open each section for the selected month.
- Restore a ZIP or legacy JSON export over existing financial records after reviewing the file and confirming replacement. Cancelling, a stale preview or a failed restore preserves the current workspace.
- The monthly overview shows total income, monthly expenses including annual provisions, total planned investment and a single planned transfer per account or space. Saved revisions retain the detailed breakdown.
- Payment rows and cards show their account and optional space below the title, with the category on a separate line.
- Download financial data as a ZIP containing JSON and separate, deduplicated PNG thumbnails. Import restores the images to their accounts and income sources; existing standalone JSON exports remain supported.
- Account and income image uploads distinguish oversized files, unsupported formats and image processing failures.
- Payments can show monthly and annual records together with the All filter. The browser remembers the last payment frequency and investment type independently.
- Accounts with spaces open expanded in both list and card views. Accounts without spaces stay collapsed by default.
- Compact lists show each account, space, income, payment, financing and investment as a separate bordered row.

## [0.0.12] - 2026-12-05

### Added

- Clear financial records from Data while keeping the sign-in account, or permanently delete the account from Access and sessions. Both actions require confirmation; account deletion also requires the current password.
- Add, replace or remove images for accounts and income sources. Lists and cards show a default icon until an image is chosen. Financial JSON files include the saved thumbnails. Database migrations add nullable image columns to accounts and income sources.

### Changed

- Investments opens on All and can be filtered by the instrument types present in the portfolio. The sidebar links to the planner as Monthly overview.
- Option selectors and the three Preferences sections sort by their visible labels in the current interface language. Record lists and cards group edit, archive and delete under one Options button.
- The Payments section separates monthly and annual payments. Annual payments show the annual total above the monthly provision. Assign and filter by ten categories with icons; existing uncategorised records appear under Other.
- Switch between compact lists and cards for accounts, spaces, income, payments, financing and investments. The browser remembers the view across these sections. Accounts and spaces sort by title; income and payments also sort by start date or amount.
- Financing and investments highlight the latest reported debt or valuation, with actions on a separate row below it in both list and card views.
- Stay signed in for up to 7 days between visits, with a maximum of 30 days per new session.

## [0.0.11] - 2026-12-04

### Changed

- Open a month to see net income, fixed monthly expenses, the monthly share of annual bills, account destinations and available money. Preparing a draft or allocating cash by hand is no longer part of the web workflow. Existing saved plans remain accessible and closed figures are preserved.
- Save income and planned payments directly. Annual income can be scheduled in its receipt month, without treating it as monthly income.

### Added

- Delete unused financial records with confirmation and dependency checks. Archive financing and investments by month together with their linked planning charge; reported debt, valuations and movements remain available. The database migration adds two nullable archive-month columns; existing assets remain active.

## [0.0.10] - 2026-12-04

### Fixed

- Financial JSON imports reject unusable one-off income, sources that still need archived destinations, inconsistent space archives and broken investment correction histories. Superseded revisions retain their historical destinations.
- Keep the selected planning month when visiting My account, and dismiss the mobile menu when following the project name. Expanded account cards respect the archived filter.
- Source forms flag dates that cannot cover the effective period. Financing and investment links offer payments based on their latest eligible configuration.
- Stale allocation forms keep unsaved amounts available for review and discard without allowing further edits or submission.
- Clear cached mutation data when another tab changes the session or a session refresh detects a replacement.
- Release promotion retries each image after a registry failure, reducing the need to rerun a partially completed `latest` update.

## [0.0.9] - 2026-12-04

### Changed

- Open Monthly plan from the sidebar or mobile menu, then switch between Overview, Allocation and Versions for the selected month. Existing plan links still work.
- Find Accounts and spaces, Income and Planned payments under Plan setup, and Financing and Investments under Financial tracking. My account stays separate.
- Choose a localized month and year across workspace filters, source editors and archive dialogs without relying on browser month-input support.
- Financial forms distinguish forecasts from recorded transactions and label monthly and annual amounts separately. Related account and space fields sit together, and field errors and hints are linked to their controls.
- Salary previews show net pay without invoice or VAT lines. All supported languages now distinguish planned payments, monthly availability, outstanding debt and recorded investment values, and use context-specific empty states.

### Fixed

- The local Compose Watch app rebuilds when the root project version changes so the sidebar no longer keeps the previous build's version.

## [0.0.8] - 2026-12-04

### Added

- Add US English, French (France), Italian, German, Portuguese (Portugal), Dutch, Polish and Swedish alongside UK English and Spanish. Verification and password reset emails follow the active interface language.
- Choose a date format independently of language and number format. Financial inputs now also accept space-separated thousands in locales that use them.
- See the current project version below Sign out in the sidebar and mobile menu.
- Run the app locally on macOS with OrbStack, live source reload and a persistent development database using `./run-dev.sh`.
- Show or hide individual password fields when signing in, creating an account or resetting a password.
- Choose an automatic, light or dark theme under **My account → Preferences**, alongside separate language, number format and workspace settings.

### Fixed

- Start the API server alongside the TypeScript watcher so the local web app can connect while developing.
- Accept Vite's advertised `http://localhost:5173` origin for sign-in and registration in the OrbStack development stack.

### Changed

- Align sign-in, registration and password recovery forms and clarify how to move between them.
- Sort the “My account” links, language choices and currencies by their names in the active interface language.
- Give account pages the same responsive content width as workspace pages.
- Switch planning months directly beneath the overview, allocation or history title, without relying on browser support for a month input.
- Keep the selected planning month across workspace pages and use the selected recurrence when adding income. Distinguish the applicable source from scheduled edits and show destination availability for the operation's period.
- Show localized months, dated payment schedules, creation and closure times, and monthly asset plans separately from reported values. Identify saved allocation totals while editing.

## [0.0.7] - 2026-12-04

### Changed

- Require the Compose installation and restart checks to pass on both `linux/amd64` and `linux/arm64` before publishing a release.

## [0.0.6] - 2026-12-04

### Added

- A project-local `pre-push` OpenCode skill for running the service-free CI checks before pushing.

### Changed

- Replace the summation symbol with the Margin mark across the app, project website, favicons, and README.
- Use a shared HTML layout for email verification and password resets, with localized plain-text alternatives.
- Follow system light and dark appearance throughout the web app, use drawer navigation on narrow tablets, and improve metric, movement and dialog layouts on phones.
- Put monthly availability and allocation before charts, distinguish reported asset values from planned amounts, and simplify access to installation and releases on the project website.
- Index the current specifications in `AGENTS.md`, including how contributors maintain the changelog and prepare release notes.

## [0.0.5] - 2026-12-03

### Added

- Optional SMTP password recovery for verified email addresses. Users can verify their mailbox in Security settings and reset their password with a single-use link. Operator recovery remains available without SMTP.

## [0.0.4] - 2026-12-03

### Added

- English and Spanish throughout the application, browser language detection with English fallback, and browser-local language and number format preferences.
- A workspace currency setting for EUR or USD before entering financial data. Existing workspaces retain EUR; imports and financial operations must use the workspace currency.

## [0.0.3] - 2026-12-03

### Changed

- Automatically tag and publish new project versions, including release notes and deployment files, after CI passes on `main`.

## [0.0.2] - 2026-12-03

### Changed

- Align the workspace package versions and OpenAPI release metadata with the changelog.
- Ship Compose and a version-pinned environment template with stable releases; publish a `latest` image alias alongside version and commit tags.
- Use a single deployment configuration and apply pending migrations at API startup. Existing database volumes, migration history and explicit connection URLs remain supported.
- Exercise the release Compose installation, proxy and restart in CI.

### Fixed

- Honor the documented financial JSON import size through Nginx and the API request parser.
- Use the commitment revision effective for the displayed month in linked financing and investment records, and refresh those records after commitment changes.
- Reject imports with mismatched historical source revisions or missing allocation destinations before writing.
- Preserve unsaved allocations on version conflicts and keep late responses from replacing newer plans or signing out a newer session.

## [0.0.1] - 2026-09-14

### Added

- Web registration, login, and independent private financial workspaces.
- Monthly planning, accounts and spaces, income, commitments, provisions, allocations, and historical snapshots.
- Financing records, investment movements, and manual valuations.
- Financial JSON export and validated, atomic import into an empty workspace.
- Responsive Spanish application and English project website with automatic system theme.
- Docker Compose configurations, environment templates, CI and release-image workflows, project documentation, and MIT license.
