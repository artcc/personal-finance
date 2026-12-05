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
  <a href="#getting-started"><strong>Getting started</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#documentation"><strong>Documentation</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/artcc/personal-finance/issues"><strong>Feedback</strong></a>
</p>

Personal Finance brings your income, commitments, accounts, financing, and investments into one monthly view. Understand what is available, decide where it should go, and keep a clear record of your plans over time.

Each registered user has an independent financial workspace. A portable ZIP lets you move your financial records and saved images between installations.

> [!IMPORTANT]
> **For personal use on a private network.** Run Personal Finance on your own local server with Docker Compose. Do not expose it to the public internet through port forwarding, a public reverse proxy, or a public tunnel. If you need access away from home, connect to your network through a private VPN.

## Highlights

| | |
| --- | --- |
| **The monthly picture** | Plan income, recurring costs, and annual provisions together. |
| **A purpose for every amount** | See how much to set aside in each account and space. |
| **History that stays intact** | Preserve closed months when future income or commitments change. |
| **Your own workspace** | Separate user accounts with private financial records and session-based access. |
| **Self-hosted and open source** | Deploy in your own environment and explore the code under the MIT license. |

## Features

### Monthly planning

- Open a month to see net income, fixed expenses and the amount left to spend.
- Include one monthly share of each annual bill; see upcoming instalments separately.
- See which accounts receive income and where to keep money for each payment.
- Browse saved monthly history and charts.

### Accounts, income, and commitments

- Organize accounts and spaces as destinations for income and payments.
- Switch between list and card views. Accounts and income sources can have an optional thumbnail.
- Set up monthly, annual or one-off income, including net salary and professional income.
- Record professional-income tax and commission components.
- Manage fixed costs, subscriptions, installment schedules, and annual provisions.
- Browse monthly and annual payments separately and filter them by category.
- Change future inputs while preserving the source details used by earlier plans.

### Financing and investments

- Keep financing details, payment schedules, and reported debt figures together.
- Link financing payments and investment contribution plans to monthly commitments.
- Record actual investment contributions, purchases, sales, and unit movements.
- Enter manual valuations and explicitly reported opening positions.

### Access and data portability

- Register and sign in through the web interface.
- Keep each user's accounts, plans, and financial records private to that user.
- Under **My account → Access and sessions**, review active sessions or sign out on other devices. You can also permanently delete your account, financial records and sessions by confirming with your current password.
- Verify your email in **Access and sessions** to enable self-service password recovery when the operator has configured SMTP. See [email setup and operator recovery](specs/development.md#account-recovery).
- Under **My account → Data**, download a ZIP containing `data.json` and the saved account and income thumbnails as PNG files.
- Preview a ZIP or an earlier application JSON export in a workspace with the same currency. Confirming replacement permanently replaces your financial records and their images, including closed plans and history. Cancelling or a failed import keeps your current data intact.
- To start over, confirm **Delete all financial data** in **Data**. This clears even closed plans and history, but keeps your sign-in account. Export a copy first if you want to keep those records.
- Under **My account → Preferences**, choose the theme, interface language, number format and date format for this browser. Workspace currency (EUR or USD) is separate and can be set before entering financial data.

Personal Finance focuses on monthly planning. Financial records are entered manually or imported from a compatible application export; it does not synchronize bank accounts or track individual everyday purchases. Investment movements and valuations are recorded explicitly, without automatic market prices or realized-profit calculations.

## A simple monthly routine

1. **Set up your workspace.** Add accounts, income, recurring commitments, and annual obligations.
2. **Open the month.** Read what comes in, which bills and provisions it covers, and what remains.
3. **Check the destinations.** The totals by account follow automatically from the configured sources. The app does not execute bank transfers or mark bills as paid.

## Getting started

### Requirements

- A server with Docker Engine and Docker Compose v2 with support for `--wait`.
- An HTTPS origin on your private network and a reverse proxy forwarding to the web container.

### Deploy with Docker Compose

1. **Open [Releases](https://github.com/artcc/personal-finance/releases/latest).** In a new installation directory, download the release assets `docker-compose.yaml` and `env.example`. Save `env.example` as `.env`. Git, Node.js and the source tree are not required.

2. **Set two values in `.env`:** `POSTGRES_PASSWORD` to a unique password and `APP_ORIGIN` to the exact HTTPS origin you use in your browser (for example `https://finance.home.arpa`, without a trailing slash). The release template sets `IMAGE_TAG` to the release tag for both the API and web. Keep it to run that version, or set `IMAGE_TAG=latest` to follow stable releases. Compose also uses `latest` if `IMAGE_TAG` is unset or empty. PostgreSQL uses a separate, fixed image tag.

3. **Start in that directory:**

   ```sh
   docker compose pull
   docker compose up -d --wait
   ```

4. **Connect your reverse proxy and register.** Terminate HTTPS at the proxy and forward requests to `http://127.0.0.1:8080` from the host, or `http://web:8080` from a container on a shared network with `web`. From your private network, open the URL set in `APP_ORIGIN` and register. PostgreSQL stores data in a persistent volume; the API applies pending migrations at startup.

**To update:** download the new release’s Compose file and compare its environment template with your existing `.env`. Keep your credentials and database volume. If you pin versions, set `IMAGE_TAG` to the new release tag; if you use `latest`, leave it unchanged. Run the two commands in step 3 again to pull the images and recreate the containers. Publishing a release does not update a running installation.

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
| PostgreSQL, Prisma | Persistence and versioned database migrations |
| OpenAPI | API contract and generated TypeScript client |
| i18next, Intl | Translations and locale-aware presentation |
| Vitest, Playwright | Unit, integration, and browser testing |
| Docker Compose, GitHub Actions | Self-hosted deployment and delivery workflows |

## Architecture

The project is a **modular monolith in a pnpm monorepo**, with separate web and API applications. Financial rules live in the API domain layer, independent of the framework and database. Application services orchestrate use cases and transactions; infrastructure handles persistence and external boundaries.

Money uses exact integer cents and decimal arithmetic. The web consumes a generated OpenAPI client, while financial calculations remain authoritative on the server.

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

To review changes locally on macOS with OrbStack, first save the development PostgreSQL password in macOS Keychain. Run this command once and enter the password at the prompt:

```sh
security add-generic-password -U -a postgres -s personal-finance-dev -w
```

With OrbStack running, start `./run-dev.sh` from the repository root and open Vite's **Local** URL, `http://localhost:5173`. See [Local development with OrbStack](specs/development.md#local-development-with-orbstack) for live reload and how to stop the stack.

The workspace requires **Node.js 26.8.2 or newer within 26.x** and **pnpm 12.4.1**. Dependencies are pinned in the manifests and lockfile.

Deployment uses one Compose file and one environment template. Editing and linting the source need no database. Developers running the full application from source supply a separate PostgreSQL database as described in the development guide.

For source installation and linting, the project-local helper keeps package-manager caches inside the repository:

```sh
node scripts/pnpm-local.mjs install --ignore-scripts
node scripts/pnpm-local.mjs lint
```

This installs dependencies without running lifecycle scripts. Prisma and API-client artifacts are generated by the build pipeline. See the [development guide](specs/development.md) for the database setup, generation order, development server, and available build/test commands.

Code and documentation are written in English. Application text lives in i18n resources with English semantic keys; user-entered names retain their original language.

## Documentation

| Guide | Contents |
| --- | --- |
| [Changelog](CHANGELOG.md) | Notable changes by version |
| [Product overview](specs/product.md) | Purpose, capabilities, and financial workflow |
| [Specification index](AGENTS.md#specifications) | Current specifications by subject |
| [Data portability](specs/data-portability.md) | ZIP layout, import behavior, and JSON compatibility |
| [Architecture](specs/architecture.md) | Modules, layers, persistence, and consistency |
| [Development](specs/development.md) | Local setup, scripts, generation, and CI |
| [Docker deployment](specs/release-images.md) | Image delivery, Compose configuration, and migrations |
| [Project versioning](specs/versioning.md) | Release checklist and API and file compatibility versions |
| [Changelog management](specs/changelog.md) | Unreleased entries, categories and release notes |
| [Application interface](specs/interface.md) | Design language, interaction, and accessibility |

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
