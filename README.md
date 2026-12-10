<p align="center">
  <img src="docs/assets/favicon.svg" alt="Personal Finance" width="80" height="80" />
</p>

<h1 align="center">Personal Finance</h1>

<p align="center">
  <strong>Your month. A little clearer.</strong><br />
  An open-source, self-hosted monthly financial planner.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-0f766e?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178c6?style=flat-square&amp;logo=typescript&amp;logoColor=white" alt="Strict TypeScript" />
  <img src="https://img.shields.io/badge/Deploy-Docker_Compose-2496ed?style=flat-square&amp;logo=docker&amp;logoColor=white" alt="Deploy with Docker Compose" />
  <img src="https://img.shields.io/badge/Interface-10_locales-0f766e?style=flat-square" alt="Interface: 10 locales" />
</p>

<p align="center">
  <a href="#features"><strong>Features</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#agent-access-mcp"><strong>Agent access</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#getting-started"><strong>Getting started</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#documentation"><strong>Documentation</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/artcc/personal-finance/issues"><strong>Feedback</strong></a>
</p>

Personal Finance answers two questions: **How much is available this month?** and **How much should I set aside in each account or space?** Each user has a private workspace in EUR, USD, GBP, PLN or SEK. You enter your own figures; the planner does not connect to your bank, execute transfers or track everyday purchases.

> [!IMPORTANT]
> **For personal use on a private network.** Run Personal Finance on your own local server with Docker Compose. Do not expose it to the public internet through port forwarding, a public reverse proxy, or a public tunnel. If you need access away from home, connect to your network through a private VPN.

## A simple monthly routine

1. **Set up your workspace.** Add accounts and spaces, income, recurring payments and annual bills. Link financing instalments and planned investment contributions where applicable.
2. **Open a month.** The overview starts with spendable income and subtracts monthly payments, the month's share of annual bills, recorded expenses and planned investment contributions. An annual bill is not deducted again when it falls due.
3. **Check where the money goes.** Expand a transfer to see the payments, provisions, contributions or tax reserves behind it. Each space has its own total, separate from amounts going directly to its parent account.

## Features

### Monthly planning

- Compare total spendable income, monthly expenses and planned investment beneath **Available this month**.
- Switch between a pie chart and horizontal bars to explore the breakdown. When the month has a shortfall or no positive spendable income, the overview shows exact amounts instead.
- In the current month, expand **Payments this week** above availability to see what is scheduled from Monday to Sunday. The weekly total does not reduce availability again.
- Open **Versions** for a month with saved revisions to inspect its sources, scheduled due dates and history. Viewing an overview does not create or overwrite a plan.

### Accounts, income, and commitments

- Organize accounts and spaces as destinations for income and payments.
- Switch between list and card views. Accounts and income sources can have an optional thumbnail.
- Set up monthly, annual or one-off income, including net salary and professional income. Salary entries can also show gross annual pay and a maximum bonus; only net pay contributes to the plan.
- Record professional-income tax and commission components. In either income list, **Total income** shows the spendable income for the selected month and filters.
- Manage fixed costs, subscriptions, installment schedules, and annual provisions.
- Filter payments by frequency and category. **Monthly** totals the month's payments; **Annual** separates the configured annual total from this month's provision; **All** combines monthly payments and provisions on the same monthly basis.
- Expand **Breakdown by category** to compare payments across the filtered view. Select a category to see its payments, or clear the category to return to the full list.
- Change future inputs while preserving the source details used by earlier plans.

### Financing and investments

- **Financing:** compare the original principal, instalments planned for the selected month and latest reported outstanding debt. Partial totals show how many agreements have a known amount. Scheduled payments do not establish repayment.
- **Investments:** view the whole portfolio or select an instrument type. Compare the month's planned contributions with lifetime recorded inflows, outflows and net cash flow. Net cash flow is not profit or portfolio value.
- Record an opening position, contributions, withdrawals, purchases, sales and dated valuations. Actual movements are never inferred from a plan.

Income, Financing, Payments and Investments calculate totals across all records matching the filters, including those on other pages. Switching between list and cards keeps the same amounts.

### Access and data portability

- Register and sign in through the web interface. A skippable welcome guide introduces the monthly overview, destinations and the difference between planned and recorded amounts.
- Keep each user's accounts, plans, and financial records private to that user.
- Open **My account → Profile** or select your avatar to change your display name and photo.
- Under **My account → Security**, review active sessions or sign out on other devices. You can also permanently delete your account, financial records and sessions by confirming with your current password.
- Verify your email in **Security** to enable self-service password recovery when the operator has configured SMTP. See [email setup and operator recovery](specs/development.md#account-recovery).
- Under **My account → Data**, download a ZIP containing `data.json` and the saved account and income thumbnails as PNG files.
- Preview a ZIP or an earlier application JSON export in a workspace with the same currency. Confirming replacement permanently replaces your financial records and their images, including closed plans and history. Cancelling or a failed import keeps your current data intact.
- To start over, confirm **Delete all financial data** in **Data**. This clears even closed plans and history, but keeps your sign-in account. Export a copy first if you want to keep those records.
- Under **My account → Preferences**, choose the theme, interface language, number format and date format for this browser. Workspace currency (EUR, USD, GBP, PLN or SEK) is separate and can be set before entering financial data.

### Agent access (MCP)

OpenCode, Codex, Claude Code (Anthropic) and other compatible Model Context Protocol (MCP) clients can work with your financial workspace. With read-only access, try asking **“How much should I set aside in each space this month?”** The agent can answer without creating a plan. With write access, it can also manage accounts, income, payments and monthly plans, or record debt balances and investment movements.

1. In **My account → Integrations**, choose **Enable MCP**. Access is disabled by default; leave the write checkbox unchecked for read-only access.
2. Copy the personal token when it appears and set `PERSONAL_FINANCE_MCP_TOKEN` in **the client's environment**. The token is shown only once.
3. Copy the example for your client and replace `https://localhost_or_ip_server/api/v1/mcp` with the server URL shown on the same page. For other agents, follow their instructions for adding a remote MCP server over Streamable HTTP with a bearer token. The client must be able to reach your private HTTPS origin; no additional container or port is needed.

One token serves all clients connected to your account. It does not expire or rotate on a schedule. Disabling MCP revokes it for all clients; resetting your password also revokes it. The client's AI provider may receive the data the agent reads. Exports, restores and workspace erasure remain in the web interface.

See the [tool catalog and client examples](specs/integrations.md). MCP access requires Personal Finance 0.1.15 or later.

## Getting started

### Requirements

- A server with Docker Engine and Docker Compose v2 with support for `--wait`.
- An HTTPS origin on your private network and a reverse proxy forwarding to the web container.

### Deploy with Docker Compose

1. **Open [Releases](https://github.com/artcc/personal-finance/releases/latest).** In a new installation directory, download the release assets `docker-compose.yaml` and `env.example`. Save `env.example` as `.env`. Git, Node.js and the source tree are not required.

2. **Set two values in `.env`:** `POSTGRES_PASSWORD` to a unique password and `APP_ORIGIN` to the exact HTTPS origin you use in your browser (for example `https://finance.home.arpa`, without a trailing slash). To configure CoinMarketCap, you can also set `COINMARKETCAP_API_KEY`; it is passed only to the API container. The Integrations page reports whether the value is present, but does not validate the key or fetch prices yet. The release template sets `IMAGE_TAG` to the release tag for both the API and web. Keep it to run that version, or set `IMAGE_TAG=latest` to follow stable releases. Compose also uses `latest` if `IMAGE_TAG` is unset or empty. PostgreSQL uses a separate, fixed image tag.

3. **Start in that directory:**

   ```sh
   docker compose pull
   docker compose up -d --wait
   ```

4. **Connect your reverse proxy and register.** Terminate HTTPS at the proxy and forward requests to `http://127.0.0.1:8080` from the host, or `http://web:8080` from a container on a shared network with `web`. From your private network, open the URL set in `APP_ORIGIN` and register. PostgreSQL stores data in a persistent volume; the API applies pending migrations at startup.

**To update:** keep your existing `.env`, Compose project name and database volume. Take a database backup before a schema upgrade; a user's financial ZIP does not include credentials and cannot restore the installation. Download the new release’s Compose file and compare its environment template with your `.env`. If you pin versions, set `IMAGE_TAG` to the new release tag; if you use `latest`, leave it unchanged. Run the two commands in step 3 again to pull the images and recreate the containers.

See the [Docker Compose and image delivery guide](specs/release-images.md) for registry access, migrations, and Portainer usage.

### Container images

| Component | Image |
| --- | --- |
| API | `ghcr.io/artcc/personal-finance-api` |
| Web | `ghcr.io/artcc/personal-finance-web` |

When a new project version passes CI on `main`, GitHub Actions creates its Git tag and publishes the release with deployment files and images for **`linux/amd64`** and **`linux/arm64`**. Both images receive version and commit SHA tags. The final workflow step promotes them to `latest` if GitHub marks that release as latest.

## Technologies

| Technology | Purpose |
| --- | --- |
| TypeScript | Strictly typed application code |
| React, Vite, React Router | Web interface and navigation |
| TanStack Query | Remote state and cache management |
| React Hook Form, Zod | Forms and input validation |
| Tailwind CSS | Interface styling |
| NestJS, Fastify | Modular REST API |
| MCP TypeScript SDK | Financial tools for agents over Streamable HTTP |
| PostgreSQL, Prisma | Persistence and versioned database migrations |
| OpenAPI | API contract and generated TypeScript client |
| i18next, Intl | Translations and locale-aware presentation |
| Vitest, Playwright | Unit, integration, and browser testing |
| Docker Compose, GitHub Actions | Self-hosted deployment and delivery workflows |

## Architecture

The project is a **modular monolith in a pnpm monorepo**, with separate web and API applications. Financial rules live in the API domain layer, independent of the framework and database. Application services orchestrate use cases and transactions; infrastructure handles persistence and external boundaries.

Money uses exact minor units in the workspace currency; quantities and rates use exact decimal arithmetic. The web uses a generated OpenAPI client. MCP clients authenticate with a personal token scoped to one user's workspace. Both interfaces use the same server-side financial rules.

```text
apps/api/             API, domain rules, persistence, and migrations
apps/web/             React application and interface translations
packages/api-client/  Generated API client package
infra/docker/         Container build and web-server configuration
specs/                Engineering documentation and feature specifications
docs/                 Static English project website
```

See the [architecture guide](specs/architecture.md) for module boundaries, data relationships, and transaction design.

## Development

**On macOS with OrbStack**, save the development database password in Keychain, and optionally the CoinMarketCap API key:

```sh
security add-generic-password -U -a postgres -s personal-finance-dev -w
security add-generic-password -U -a coinmarketcap -s personal-finance-dev -w
```

Each command prompts for its value. `run-dev.sh` prefers a Keychain entry and falls back to the corresponding shell environment variable if it is absent. The database password is required; the CoinMarketCap key is optional. Then run `./run-dev.sh` and open `http://localhost:5173`. The development stack has its own database volume, separate from a release installation. See [local development with OrbStack](specs/development.md#local-development-with-orbstack) for details.

**For a native source checkout**, use Node.js **26.8.2 or newer within 26.x** and pnpm **12.4.1**. The project-local helper keeps caches inside the repository. Installing and linting need no running database:

```sh
node scripts/pnpm-local.mjs install --ignore-scripts
node scripts/pnpm-local.mjs lint
```

This installs dependencies without running lifecycle scripts. Prisma and API-client artifacts are generated by the build pipeline. See the [development guide](specs/development.md) for the database setup, generation order, development server, and available build/test commands.

Code and documentation are written in English. Application text lives in i18n resources with English semantic keys; user-entered names retain their original language.

## Documentation

| Guide | Contents |
| --- | --- |
| [Agent integrations](specs/integrations.md) | MCP tools, permissions, token lifecycle and client configuration |
| [Application interface](specs/interface.md) | Design language, interaction, and accessibility |
| [Architecture](specs/architecture.md) | Modules, layers, persistence, and consistency |
| [Changelog](CHANGELOG.md) | Notable changes by version |
| [Changelog management](specs/changelog.md) | Unreleased entries, categories and release notes |
| [Data portability](specs/data-portability.md) | ZIP layout, import behavior, and JSON compatibility |
| [Development](specs/development.md) | Local setup, scripts, generation, and CI |
| [Docker deployment](specs/release-images.md) | Image delivery, Compose configuration, and migrations |
| [Monthly planning](specs/monthly-planning.md) | Availability, transfers by destination and saved revisions |
| [Payments](specs/commitments.md), [financing](specs/financing.md) and [investments](specs/investments.md) | Payment schedules, reported debt, movements and section totals |
| [Product overview](specs/product.md) | Purpose, capabilities, and financial workflow |
| [Project versioning](specs/versioning.md) | Release checklist and API and file compatibility versions |
| [Specification index](AGENTS.md#specifications) | Current specifications by subject |

The standalone project website lives in [`docs/`](docs/). Open `docs/index.html` directly in a browser to view it; its HTML, CSS, JavaScript, and assets require no build step.

## Contributing

Contributions are welcome. Use [GitHub Issues](https://github.com/artcc/personal-finance/issues) to report a bug or discuss a feature, and open a pull request for focused changes.

Before working on the code, read the [project guidelines](AGENTS.md), [architecture](specs/architecture.md), and the relevant [specification](AGENTS.md#specifications). Keep the spec and implementation in sync, preserve exact calculations, user isolation and historical records, and include meaningful tests for changes to financial behavior. Please use synthetic data when sharing examples or reproductions.

## License

Licensed under the [MIT License](LICENSE).

Copyright © 2026 Arturo Carretero Calvo.

## Author

**Arturo Carretero Calvo**

- [GitHub](https://github.com/artcc)
- [Website](https://www.arturocarreterocalvo.com)

<p align="center">
  <strong>Your plan. Your data. Your server.</strong>
</p>
