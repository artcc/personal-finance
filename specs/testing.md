# Testing Strategy

Status: phase-2 CI success reported by the owner. Phase-3 authentication, isolation, and browser tests are authored for CI and have not been run locally. The broader financial test strategy remains planned for subsequent features.

## Principles

- Test meaningful financial behavior and failure modes, not framework implementation details.
- Financial domain tests should run without NestJS, Prisma, a browser, or a database.
- Persistence invariants need real PostgreSQL tests rather than ORM mocks or SQLite substitutes.
- Keep a small E2E suite for owner journeys; do not duplicate every unit case in the browser.
- Examples affected by proposed policies remain draft acceptance scenarios until those policies are approved.
- For local work, request permission before any tests, builds, linters, type checks, formatters, link checks, or other validators.

## Layers

| Layer | Planned tools | High-value evidence |
| --- | --- | --- |
| Domain | Vitest | Exact arithmetic, date boundaries, provision conservation, income components, allocation invariants |
| Application | Vitest with narrow fakes | Use-case decisions, explicit clock, refresh/override conflicts, authorization context |
| Persistence/API integration | Vitest + disposable PostgreSQL + Fastify HTTP injection | Transactions, constraints, session behavior, request validation, concurrent generation/closing |
| Web behavior | Vitest-compatible component tests; additional libraries require approval | Localized form behavior, error-code mapping, accessibility interactions, exact money input |
| E2E | Playwright | Login, prepare month, inspect explanation, allocate money, close month |
| Contract | Deterministic OpenAPI/client generation check | Generated client matches API schema |
| Visual/accessibility | Browser review and targeted automated checks when tooling is approved | Approved layout, keyboard behavior, narrow viewports, text expansion, key UI states |

## Financial acceptance matrix

| Requirement | Cases |
| --- | --- |
| Availability | Positive, zero, negative; each charge deducted once |
| Annual provisions | Divisible/non-divisible cents, full-cycle sum, mid-cycle activation, revised annual amount |
| Effective dates | Before start, start boundary, end boundary, after end, February/leap year |
| Income | Salary, direct client, platform commission, collected VAT, withholding, component rounding |
| Allocation | Parent/space exclusivity, linked charges, residual destination, under-allocation, over-allocation |
| History | Future edit after close; archive source after close; reopen preserves previous revision |
| Generation | Repeated request, simultaneous requests, failed transaction, retry without duplicate lines |
| Overrides | Survives valid refresh; source removal produces a conflict; stale version rejected |
| Investments | Unsold position, partial sale, fees, future plan, planned versus actual contributions |
| Manual entry and export | Explicit opening values and as-of dates, form persistence, complete exports, exact serialized amounts |

## Reference fixtures

Use the [spreadsheet mapping](domain/spreadsheet-mapping.md) as evidence, not as executable truth. Maintain separate fixture categories:

1. **Export reference arithmetic:** records the source's displayed EUR 3,160.00 income, EUR 2,036.08 charges, and EUR 1,123.92 availability without claiming date-correct behavior.
2. **Approved application rules:** explicit month, active revisions, cent policy, dates, and expected totals. Differences from export arithmetic must be documented.

Use small synthetic values for most tests. Do not require the owner's complete workbook to run CI. Fix time with an injected clock and choose deterministic schedules; never make assertions depend on the wall clock.

## PostgreSQL test isolation

Use a dedicated disposable test database, apply real migrations, and isolate fixtures per test group. Never point integration tests at development or production data. Use multiple real connections for concurrency tests; a single rolled-back transaction cannot demonstrate uniqueness races. Test rollback behavior explicitly.

## First useful E2E journeys

1. Register independent users through the web; log in and log out, including another open tab.
2. Configure salary, accounts, monthly commitment, and annual obligation.
3. Generate a month, expand its calculation, and view exact totals.
4. Assign the everyday spending amount and reconcile all account destinations.
5. Close the month, change a future source amount, and verify preserved history.

Add financing and export journeys when those modules are implemented. Keep financial seed data deterministic and limited to the scenario. No import tests or workbook-dependent fixtures are required.

## UI review evidence

Review desktop and mobile screenshots for overview, allocation, and commitment editing. Include loading, empty, error, shortfall, and closed states. Verify keyboard order, visible focus, labels, focus restoration after dialogs, contrast, and zoom/reflow. Screenshot comparisons do not replace semantic assertions or accessibility review.

## Implemented foundation checks and CI gates

The workflow runs formatting, lint, builds, type checking, deterministic API-client generation, migrations, unit and HTTP tests, real PostgreSQL integration tests, and desktop/mobile browser journeys. The Compose job starts both built images with a fresh PostgreSQL volume, checks web and API readiness through Nginx, checks that import requests larger than the normal request limit reach authentication, and recreates the API against the migrated database. Successful checks on `main` gate automatic publication of new versions; pull requests run the checks without publishing. See `package.json` and the [development guide](development.md).

Tests cover environment rejection, live/ready separation, safe infrastructure errors, multiple independent accounts, transaction rollback, session lifetime, cookie flags, Origin/CSRF checks, login throttling, targeted recovery, and user-scoped session revocation. Browser tests cover registration, confirmation errors, login/retry, navigation, cross-tab logout, and private-route protection. Synthetic design screenshots are review artifacts rather than financial calculation tests. The database suite requires an explicitly configured disposable database ending in `_test` and will not silently skip when configuration is missing.

The frontend session-cache regression tests use real QueryObserver subscriptions to verify that already mounted guards see login/logout transitions and that private cached data is removed. Vitest resolves the workspace client from source so these checks can also run without generating or compiling the client. E2E logout assertions first require the server's 204 response and cookie removal, then check redirects in the active and secondary tabs.

Phase-4 coverage adds exact tax/hourly calculations, annual cent conservation, inclusive dates, due-day clamping, installment totals, locale input/formatting, immutable revisions, user/relationship isolation, one-month income, stale concurrent edits, and atomic archive/reference checks. A browser journey configures an account, salary, and annual commitment and verifies that changed inputs invalidate a previously approved preview.

Browser workers use distinct test-only client addresses behind the explicitly trusted loopback CI proxy. This prevents separate browser clients and retries from sharing one artificial rate-limit bucket. Production limiter settings are unchanged, and the dedicated API test still verifies the normal rate-limit response.

Phase-5 tests add availability/allocation conservation, exact VAT separation, explicit deficit acknowledgement, override compatibility, duplicate remainder rejection, concurrent generation/closing, monotonic versions across reopening, closed-row database protection, and rejection of stale refresh previews. A real browser journey prepares a month from configured sources, allocates everyday spending plus a remainder, closes it, changes the source configuration, and checks the preserved historical version after reopening. No phase-5 runtime test result is claimed until CI runs.

The owner subsequently reported phase-5 CI green. Phase-6 tests now cover exact unit balances, unknown opening capital, sales without enough units, same-day correction order, invalid void rollback, dated debt/valuation records, duplicate/cross-user source links, protected linked-source categories, and the separation between actual movements and monthly plan charges. A browser journey creates a financing and investment, records debt and unit movements, and enters a manual valuation. These new tests have not been run locally; current CI evidence is pending.

The owner subsequently reported phase-6 CI green. The current JSON-portability tests cover exact file version/model validation, unknown fields, broken references, identity remapping, exclusion of authentication data, closed-plan amount preservation, rejection of nonempty destinations, and a database-failure probe that verifies rollback of earlier imported collections. A browser test downloads the JSON and imports it into a different empty authenticated workspace. These new tests remain CI-only and unexecuted locally.

Markdown is reviewed separately and excluded from the source/configuration formatting gate to avoid unrelated document rewrites. Pin supported tool versions and provide required test services. Coverage reports are diagnostic; no arbitrary coverage percentage substitutes for testing financial invariants in later phases.

Local validation requires the owner's approval. For this review the approved scope includes locked dependency installation with scripts disabled, lint, formatting, and selected unit tests on the existing Node installation. Compilation, database, container, and browser checks remain in CI.

## Documentation-only validation proposal

For phases 0 and 1, the smallest relevant executable check is a read-only local Markdown link/anchor check limited to the newly authored documentation and an English-language consistency review. Ask the owner before running it. No dependency installation, formatting rewrite, application build, or complete test suite is required for this documentation change.
