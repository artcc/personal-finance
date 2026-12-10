# Agent Instructions

## Product boundaries

Build a self-hosted monthly financial planner with web registration and independent user accounts. Read [the product definition](specs/product.md) and [architecture](specs/architecture.md) before implementing features. Each user's financial data is private to that user. Everyday purchase tracking, spreadsheet import, and bank synchronization are outside the scope. Manual entry and compatible application ZIP/JSON restore are supported. Import must validate models and relationships, remap identifiers to the authenticated user, and commit atomically. Ordinary import requires an empty financial workspace. Replacing an existing one additionally requires explicit confirmation bound to both the reviewed file and the current user's workspace state; clear and import in one transaction.

Each operator deploys through Docker Compose with their own environment file. Do not access or configure an operator's server. Automatic backups and Restic are outside the product. Publishing the static website or changing repository visibility requires explicit authorization.

## Specifications

Keep one Markdown file per subject directly under `specs/`. Link every spec here. Specs describe current behavior, invariants and supported workflows. Keep release history in `CHANGELOG.md`; reserve `docs/` for the static project website.

| Subject | Current specifications |
| --- | --- |
| Scope and architecture | [Product](specs/product.md), [architecture, money and dates](specs/architecture.md) |
| Identity and workspace | [Authentication and recovery](specs/authentication.md), [accounts, spaces and currency](specs/accounts.md) |
| Agent integrations | [Personal MCP access and tools](specs/integrations.md) |
| Planning | [Income](specs/income.md), [commitments](specs/commitments.md), [monthly expenses](specs/monthly-expenses.md), [monthly plans, allocation and history](specs/monthly-planning.md) |
| Assets and data | [Financing](specs/financing.md), [investments](specs/investments.md), [CoinMarketCap market data](specs/market-data.md), [JSON portability](specs/data-portability.md) |
| Presentation | [Application interface](specs/interface.md), [adding an interface language](specs/languages.md), [public website](specs/project-website.md) |
| Engineering and delivery | [Development and verification](specs/development.md), [deployment and images](specs/release-images.md), [versioning](specs/versioning.md), [changelog management](specs/changelog.md) |

## Language

- Author code, identifiers, comments, filenames, documentation, test names, API codes, and commit messages in English.
- Translate all frontend copy into every supported locale listed in `apps/web/src/i18n/preferences.ts`. Keep message keys and interpolation variables in sync across every locale, including regional variants such as `en-US`. The `en-US` bundle is built from `en-GB` plus US-specific overrides; i18next must not fall back for missing keys. Browser language detection selects `en-GB` only when no supported locale matches.
- The standalone project website under `docs/` uses English HTML copy, as requested by the owner.
- Do not hardcode visible copy, accessibility labels, validation messages, or toast text in components.
- Preserve user-entered names and original reference labels in their original language.
- Project language rules govern repository content; follow the owner's preferred language for conversation.

## Before editing

1. Read the relevant specifications and their implementations before editing.
2. Inspect existing work and preserve changes you did not create.
3. Use the code as the baseline for existing behavior. If a spec differs, establish what the implementation does and correct the spec; if the discrepancy may be a bug or an unresolved financial policy, raise it rather than silently accepting it. Change behavior only within the requested scope.
4. When fixing a bug, explain its root cause before making the fix.
5. Keep changes minimal, coherent, and within the requested phase or feature.

## Architecture

- Use the pnpm monorepo with `apps/api`, `apps/web`, and `packages/api-client`.
- Keep financial domain rules in the API domain layer, independent of NestJS, Prisma, HTTP, and UI frameworks.
- Put use-case orchestration and transaction requirements in application services; implement external interfaces in infrastructure.
- Keep HTTP controllers thin. Validate at boundaries and enforce domain invariants inside the domain.
- Use narrow module interfaces. Do not import another module's persistence adapters or Prisma models into domain code.
- Derive the current user from the authenticated server-side session or, only on the MCP transport, the validated personal token. Scope financial reads, writes, exports, and relationship checks to that user; never trust a caller-supplied user ID to authorize access. Do not expose whether another user's resource exists.
- Review the MCP impact of every API feature. When adding, changing or removing a financial capability within [the MCP scope](specs/integrations.md#financial-capabilities), update the affected tools, permissions, tests and specification in the same change. Keep web-only operations outside MCP.
- Introduce ports where a real boundary needs isolation; avoid generic repositories or abstractions that add no domain value.
- Generate the frontend API client from OpenAPI. Do not maintain duplicate handwritten response types or edit generated code manually.
- Use TanStack Query for remote state and React Hook Form/Zod for form validation. Final calculations come from the API.
- Do not add microservices, queues, caches, or packages without a demonstrated requirement and approval for dependencies.

## Financial integrity

- Use exact minor units in the workspace currency (EUR, USD, GBP, PLN or SEK) and exact decimal arithmetic for quantities, rates, and cost calculations.
- Serialize money and decimals according to [money and calendar](specs/architecture.md#money-and-calendar); never rely on binary floating-point arithmetic for financial results.
- Keep calendar dates, planning months, and UTC audit timestamps distinct.
- Separate expected cash, spendable income, provisions, payments, and allocations.
- Transfers and allocation instructions must not create duplicate planning charges.
- Do not infer actual contributions, sales, balances, or historical transactions from a plan or elapsed time.
- Preserve closed snapshots and source provenance. Changes require explicit revisions and audit events.
- Keep plan generation idempotent and state transitions transactional; reject stale concurrent edits.
- The workbook is optional historical reference, not a development dependency. Do not alter or delete owner files without authorization, or copy apparent spreadsheet formula defects into business rules.

## UI/UX

- Follow the [application interface](specs/interface.md) and [public website](specs/project-website.md) specifications.
- Treat design quality as acceptance criteria: spacing, typography, visual hierarchy, mobile behavior, and states must be implemented deliberately.
- Use shared semantic tokens and reusable component variants rather than one-off styling.
- Include empty, loading, error, read-only, and negative-availability states where relevant.
- Preserve keyboard access, visible focus, accessible labels, and textual meaning independent of color.
- Format values using locale-aware presentation. Do not expose backend errors or raw exception messages as user copy.
- Show month choices in calendar order (January to December). Sort other option choices alphabetically by the displayed label using the active interface locale. Use the shared `Select` component for dropdowns and `sortByLabel` for alphabetically ordered custom controls. Keep the stored values and defaults independent of display order.

## Dependencies and validation

- Ask before adding or updating dependencies, even when the technology family was previously agreed.
- Ask before running tests, builds, linters, type checks, formatters, link checkers, or other validation commands.
- Propose the smallest relevant check first and describe what it establishes.
- Before pushing, use the [pre-push skill](.opencode/skills/pre-push/SKILL.md) for the local CI checks. Obtain approval for the sequence if it has not already been requested.
- Do not run full test suites automatically. Broaden approved checks only when new failures or changes justify it and permission covers the scope.
- Write meaningful tests for financial rules, persistence invariants, and important journeys. Avoid tests that merely mirror implementation.
- Document commands only after they exist. See `package.json` and [the development guide](specs/development.md) for the implemented scripts.
- Local checks may use the existing Node installation with the owner's approval. Never start Docker, OrbStack, containers, PostgreSQL, or other services for local validation. Never install Chromium, Playwright browsers, or similar tools for local checks. Database, container and browser journeys run in CI.
- Use `node scripts/pnpm-local.mjs` for local pnpm operations so caches/state remain inside the project. Local dependency installation uses `install --ignore-scripts`.
- CI runs the configured checks automatically; do not claim CI success without actual evidence.

## Files, Git, and scope

- Work only within this project unless explicitly authorized otherwise.
- Do not initialize unrelated projects, overwrite owner files, discard changes, or run destructive Git commands.
- Ask before destructive or difficult-to-reverse operations.
- Do not commit, amend, push, create pull requests, or publish releases without an explicit request.
- Maintain `CHANGELOG.md` according to [changelog management](specs/changelog.md); add notable changes under `Unreleased` until a release is prepared.
- Before any authorized commit, inspect status, diff, and recent history; stage only intended files and exclude secrets and unintended source data.
- Do not fix unrelated pre-existing problems or perform opportunistic refactors.
- Do not delegate to subagents unless explicitly requested.

## Completion evidence

Update affected specs in the same change as the implementation. Review both against the relevant rules, examples and failure cases before delivery. Report what changed, what was actually checked, what remains unverified, and any owner decisions blocking subsequent work.
