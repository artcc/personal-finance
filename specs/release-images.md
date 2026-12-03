# Release images and deployment

## Install

Use the [README installation steps](../README.md#getting-started). Deployment needs the two files from the same GitHub release, Docker Engine with Compose v2 supporting `--wait`, and an HTTPS reverse proxy. Portainer can use the same Compose definition as a Docker Standalone stack with the corresponding environment values.

| Variable | Meaning |
| --- | --- |
| `APP_ORIGIN` | Required exact public HTTPS origin. Used for session and origin checks. |
| `POSTGRES_PASSWORD` | Required database password. Single-quote values containing `$` or `#` in `.env` to keep them literal. |
| `POSTGRES_USER`, `POSTGRES_DB` | Both default to `personal_finance`. Keep the original values when using an existing volume. |
| `DATABASE_URL` | Optional existing connection URL; takes precedence. Otherwise the API image encodes the credentials and connects to `database:5432`. |
| `IMAGE_TAG` | Release assets select their own version. `latest` (the Compose default) follows the GitHub release marked latest after promotion. |
| `WEB_PORT` | Host loopback port for Nginx, default `8080`. |
| `TRUST_PROXY` | Defaults to `false`. Configure only the known proxy IPs/CIDRs in the actual forwarding chain so login limits use the client IP. |
| `PLANNING_TIME_ZONE` | Calendar context, default `Europe/Madrid`. |

PostgreSQL starts first. Once it is healthy, the API image runs `prisma migrate deploy` against the existing migration history, then starts Node only on success. Nginx starts after the API passes its database readiness check. Restarts check for pending migrations again. No manual migration command or separate migration service is needed. A custom command in the API container bypasses automatic startup (for example, operator recovery commands).

For an external HTTPS proxy, allow the application's 32 MiB financial import plus its JSON request envelope (33 MiB transport limit). The bundled Nginx proxies `/api/` and serves the single-page web application on port 8080.

## Update and diagnose

Keep the existing `.env`, Compose project name and `postgres` volume. Take an operator-managed database backup before a schema upgrade. Download the **new release's** Compose file, compare its template with your `.env`, and set the matching `IMAGE_TAG` or opt in to `latest`. Do not replace existing credentials with template defaults.

```sh
docker compose pull
docker compose up -d --wait --remove-orphans
docker compose ps
```

In the dedicated `personal-finance` project, `--remove-orphans` also removes the retired, stopped `migrate` container from `v0.0.1`; it does not remove the database volume. The new image recognizes `DATABASE_URL` from older installations. Changing a password in `.env` does not change it in an initialized PostgreSQL database.

If startup fails, use `docker compose ps --all` and `docker compose logs --tail=80 api database`. A migration failure prevents the API from serving traffic. Resolve the cause and restart; do not delete the volume or reset migrations. Reverting an image does not revert SQL changes: a rollback requires a compatible schema or restoration of a pre-upgrade backup. A financial JSON export does not include credentials or sessions.

## CI and release publication

- Follow the [project versioning checklist](versioning.md#preparing-a-release) before publishing.
- Pushes to `main` and pull requests run lint, formatting, build, types, contract generation, migrations, unit, PostgreSQL and browser tests. A separate amd64 job builds both images, starts the actual release Compose in an isolated directory, checks database readiness and import transport through Nginx, and registers a user who must still be able to sign in after the API is recreated.
- After the Compose check succeeds on a push to `main`, CI calls the release workflow for that same commit. It verifies the four package versions and the changelog heading, then creates `vMAJOR.MINOR.PATCH` for a new stable version. Pull requests cannot publish. Release runs are serialized and never move an existing Git tag.
- API and web build natively on amd64 and arm64. After all four builds succeed, the workflow creates the multi-platform version and `sha-<full commit>` tags. Workflow summaries include digests.
- After both manifests exist, the workflow attaches `docker-compose.yaml` and the version-pinned `env.example` to a draft, then publishes it with notes from the matching changelog section. Only tag creation and release publication need `contents: write`.
- A serialized promotion checks GitHub's current latest release before assigning both `latest` tags. Retrying an older release will not intentionally promote it. GHCR updates tags per image, not atomically across two packages; wait for the full release workflow before updating, or use the release's version pin. A failed promotion can be retried.
- The package-writing jobs authenticate with `GITHUB_TOKEN`. Public repository visibility does not grant anonymous GHCR pulls: configure package visibility separately or use a read-only registry credential on the deployment host.

The original [v0.0.1 publication](https://github.com/artcc/personal-finance/actions/runs/34897204585) used native runners after an emulated ARM64 Prisma generation failure. That release has versioned images, the original one-shot migration service and no deployment-file assets or `latest` alias from its workflow. Rerunning that historical workflow does not apply the new delivery process.
