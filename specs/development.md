# Development and verification

The [root scripts](../package.json), [workspace policy](../pnpm-workspace.yaml) and [CI workflow](../.github/workflows/ci.yml) define the supported commands and runtime versions. For authorized local pnpm operations use `node scripts/pnpm-local.mjs <command>`; install with `install --ignore-scripts`. This keeps caches in the project and skips dependency lifecycle scripts. Follow the local execution limits in [AGENTS.md](../AGENTS.md#dependencies-and-validation).

## Source build and database

`build` generates the Prisma client, compiles the API, exports OpenAPI, generates and builds the API client, then type-checks and builds the web app. No running database is required to generate those artifacts. `contract:check` regenerates and compares the contract and client artifacts after a build.

For source development in a provisioned environment, set `DATABASE_URL` to a dedicated PostgreSQL database and `APP_ORIGIN` to the exact browser origin (`http://127.0.0.1:5173` for Vite). `db:migrate` applies committed migrations; `dev` prepares the generated artifacts and starts API and web development processes. Vite proxies `/api` to the API. Browser tests use the built web preview at `http://127.0.0.1:4173`.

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
