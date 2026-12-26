# Development and verification

The [root scripts](../package.json), [workspace policy](../pnpm-workspace.yaml) and [CI workflow](../.github/workflows/ci.yml) define the supported commands and runtime versions. For authorized local pnpm operations use `node scripts/pnpm-local.mjs <command>`; install with `install --ignore-scripts`. This keeps caches in the project and skips dependency lifecycle scripts. Follow the local execution limits in [AGENTS.md](../AGENTS.md#dependencies-and-validation).

CI and both Node stages in the [Dockerfile](../infra/docker/Dockerfile) use the minimum Node.js version declared in `engines.node`. CI, the Docker build and the local helper use the exact pnpm version pinned in `packageManager`. The workspace enforces strict peer dependencies and applies pnpm's minimum release age without package exceptions.

## Source build and database

`build` generates the Prisma client, compiles the API, exports OpenAPI, generates and builds the API client, then type-checks and builds the web app. No running database is required to generate those artifacts. `contract:check` regenerates and compares the contract and client artifacts after a build.

For source development in a provisioned environment, set `DATABASE_URL` to a dedicated PostgreSQL database and `APP_ORIGIN` to the exact browser origin (`http://127.0.0.1:5173` for Vite). `db:migrate` applies committed migrations; `dev` prepares the generated artifacts and starts API and web development processes. The API runs the TypeScript watcher and the Node server concurrently. Vite proxies `/api` to the API on `127.0.0.1:3000`. Browser tests use the built web preview at `http://127.0.0.1:4173`.

## Local development with OrbStack

On macOS, start OrbStack with its `orbstack` Docker context and Docker Compose 2.22 or newer (for Compose Watch). Node and PostgreSQL run inside containers. From the repository root:

1. Store the development database password in macOS Keychain. Optionally store a CoinMarketCap API key the same way. Enter each value at its prompt:

   ```sh
   security add-generic-password -U -a postgres -s personal-finance-dev -w
   security add-generic-password -U -a coinmarketcap -s personal-finance-dev -w
   ```

2. Start the stack and leave the terminal open:

   ```sh
   ./run-dev.sh
   ```

3. When Vite is ready and the API is listening, open its **Local** URL, **<http://localhost:5173>**, and register a local account. This is the browser origin accepted by the development stack. Using `127.0.0.1` or Vite's container **Network** URL changes the origin and prevents sign-in.

`run-dev.sh` prefers the Keychain entries above and falls back to `POSTGRES_PASSWORD` and `COINMARKETCAP_API_KEY` from the shell environment when an entry is absent. The database password is required; the CoinMarketCap key is optional. Do not add a real key to the committed `.env.dev.example`.

OrbStack shows the two development containers as `personal-finance-dev-app` and `personal-finance-dev-database`. The script uses the development Compose project, independently of the release `.env`. PostgreSQL keeps its data in a separate named volume. Only Vite publishes a host port, bound to loopback; `/api` requests go through Vite. At startup the app applies migrations and generates the Prisma client, the OpenAPI contract and the web client inside the container.

Compose Watch syncs web source, static assets, `index.html` and API source edits into the running container. Vite reloads the frontend; the API recompiles and restarts. A change to the root `package.json` rebuilds the development app so the version shown below Sign out matches the project manifest. After other changes to dependencies, Prisma migrations or schema, shared packages, configuration, or the API contract consumed by the web client, stop with `Ctrl-C` and rerun `./run-dev.sh`. Stopping keeps local accounts and data for the next run.

## CI

Before pushing, request `@pre-push` in OpenCode to run the [local pre-push workflow](../.opencode/skills/pre-push/SKILL.md). It covers the CI checks that can run with installed dependencies and without external services. It is an agent workflow, not a Git hook.

Pull requests and pushes to `main` run lint, formatting, build, type checks, contract regeneration and migrations. `test:unit` covers calculation, presentation and session rules; `test:http` covers health responses; `test:db` exercises PostgreSQL transactions, ownership, history and portability with a disposable migrated `_test` database. `test:e2e` runs Playwright journeys against the application on desktop and mobile Chromium. CI retains browser evidence before proceeding to the [Compose and image checks](release-images.md#ci-and-release-publication).

## Account recovery

Mail is optional. Configure `EMAIL_ENABLED=true`, `SMTP_HOST`, `SMTP_FROM` and the provider's `SMTP_USER` and `SMTP_PASSWORD` in the operator's environment. Leave both credentials empty only for a trusted relay that needs no authentication. Use `SMTP_PORT=587` and `SMTP_SECURE=false` for STARTTLS, or `SMTP_PORT=465` and `SMTP_SECURE=true` for implicit TLS. Recreate the API container after configuration changes. Reset links use `APP_ORIGIN`.

With the database running, the operator can reset an existing user's password without SMTP or prune revoked and expired sessions:

```sh
docker compose run --rm --no-deps api node dist/modules/identity/cli.js reset-password <email>
docker compose run --rm --no-deps api node dist/modules/identity/cli.js prune-sessions
```

Provide the password at the hidden prompt or on standard input, never as a command-line argument. See [authentication](authentication.md#recovery) for token expiry and session revocation.
