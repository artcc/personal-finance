---
name: pre-push
description: Run this project's local CI checks before a push, diagnose failures, and report which checks still require CI.
---

# Pre-push checks

Work from the repository root. Read `AGENTS.md`, the root `package.json` and `.github/workflows/ci.yml`. Use the same scripts as CI. If the user has not already approved the full local sequence, list the checks below and ask once before running them. Respect a narrower approval.

Use the existing Node installation and installed workspace dependencies. In the shell running the checks, set `PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN=error` and `npm_config_offline=true` in the environment so pnpm reports stale dependencies and the local wrapper cannot download a missing tool. If prerequisites are missing, report the blocker.

Run the local checks in order, stopping on failure:

1. `node scripts/pnpm-local.mjs lint` — check source with ESLint.
2. `node scripts/pnpm-local.mjs format:check` — check formatting across the repository, including unmodified files as in CI.
3. `node scripts/pnpm-local.mjs build` — generate Prisma and API client artifacts and compile the API, client and web app.
4. `node scripts/pnpm-local.mjs typecheck` — check types with the generated artifacts available.
5. `node scripts/pnpm-local.mjs contract:check` — verify that regenerating the API contract and client is deterministic.
6. `node scripts/pnpm-local.mjs test:unit` and then `node scripts/pnpm-local.mjs test:http` — run unit tests and in-process HTTP tests without a live database.

For a formatting failure, use `node scripts/pnpm-local.mjs exec prettier --write <reported-files>` only with permission to modify those files. Review the diff, repeat the failed check and continue. If a fix changes source behavior, repeat any earlier checks it affects.

Leave migrations, database tests, browser journeys and Compose/image checks to CI. Do not start services or install browsers. Report passed, failed and skipped checks separately. A failed or incomplete local run is not a pass. Invoking this skill does not stage, commit or push changes.
