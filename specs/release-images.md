# Release images and deployment

## Install

Use the [README installation steps](../README.md#getting-started). Deployment needs the two files from the same GitHub release, Docker Engine with Compose v2 supporting `--wait`, and an HTTPS reverse proxy. Portainer can use the same Compose definition as a Docker Standalone stack with the corresponding environment values.

| Variable | Meaning |
| --- | --- |
| `APP_ORIGIN` | Required exact HTTPS origin used by the browser on the private network. Used for session and origin checks. |
| `POSTGRES_PASSWORD` | Required database password. Single-quote values containing `$` or `#` in `.env` to keep them literal. |
| `POSTGRES_USER`, `POSTGRES_DB` | Both default to `personal_finance`. Keep the original values when using an existing volume. |
| `DATABASE_URL` | Optional existing connection URL; takes precedence. Otherwise the API image encodes the credentials and connects to `database:5432`. |
| `IMAGE_TAG` | Release assets select their own version. `latest` (the Compose default) follows the GitHub release marked latest after promotion. |
| `WEB_PORT` | Host loopback port for Nginx, default `8080`. |
| `TRUST_PROXY` | Defaults to `false`. Configure only the known proxy IPs/CIDRs in the actual forwarding chain so login limits use the client IP. |
| `PLANNING_TIME_ZONE` | Calendar context, default `Europe/Madrid`. |
| `COINMARKETCAP_API_KEY` | Optional server-wide CoinMarketCap API key, passed only to the API container. Integrations reports whether a value is present; never commit or expose it to the web client. |

PostgreSQL starts first. Once it is healthy, the API image runs `prisma migrate deploy` against the existing migration history, then starts Node only on success. Nginx starts after the API passes its database readiness check. Restarts check for pending migrations again. No manual migration command or separate migration service is needed. A custom command in the API container bypasses automatic startup (for example, operator recovery commands).

For an external HTTPS proxy, allow the application's 32 MiB financial import plus its JSON request envelope (33 MiB transport limit). The bundled Nginx proxies `/api/` and serves the single-page web application on port 8080.

## Update and diagnose

Keep the existing `.env`, Compose project name and `postgres` volume. Take an operator-managed database backup before a schema upgrade. Download the **new release's** Compose file, compare its template with your `.env`, and set the matching `IMAGE_TAG` or opt in to `latest`. Do not replace existing credentials with template defaults.

```sh
docker compose pull
docker compose up -d --wait --remove-orphans
docker compose ps
```

Use `--remove-orphans` only in the dedicated Compose project. It removes containers no longer defined by that project but retains the database volume. Changing a password in `.env` does not change it in an initialized PostgreSQL database.

If startup fails, use `docker compose ps --all` and `docker compose logs --tail=80 api database`. A migration failure prevents the API from serving traffic. Resolve the cause and restart; do not delete the volume or reset migrations. Reverting an image does not revert SQL changes: a rollback requires a compatible schema or restoration of a pre-upgrade backup. A financial JSON export does not include credentials or sessions.

## CI and release publication

- Follow the [project versioning checklist](versioning.md#preparing-a-release) before publishing.
- Use `ubuntu-latest` for x64 jobs in both workflows. The ARM64 Compose and image builds use `ubuntu-26.04-arm` for native execution; GitHub lists the supported labels in its [runner image catalog](https://github.com/actions/runner-images#available-images).
- Pushes to `main` and pull requests run lint, formatting, build, types, contract generation, migrations, unit, PostgreSQL and browser tests. The Compose check then runs in parallel on native `linux/amd64` and `linux/arm64` runners. Each builds the API and web images, starts the release Compose stack, checks database readiness and import transport through Nginx, and verifies that a registered user can still sign in after the API is recreated.
- After both Compose checks succeed on a push to `main`, CI calls the release workflow for that same commit. It verifies the four package versions and the changelog heading, then creates `vMAJOR.MINOR.PATCH` for a new stable version. Pull requests cannot publish. Release runs are serialized and never move an existing Git tag.
- API and web build natively on amd64 and arm64. After all four builds succeed, the workflow creates the multi-platform version and `sha-<full commit>` tags. Workflow summaries include digests.
- After both manifests exist, the workflow attaches `docker-compose.yaml` and the version-pinned `env.example` to a draft, then publishes it with notes from the matching changelog section. Only tag creation and release publication need `contents: write`.
- A serialized promotion checks GitHub's current latest release before assigning both `latest` tags. Retrying an older release will not intentionally promote it. Each image gets up to four promotion attempts, waiting 5, 10 and 15 seconds between failures. If all attempts fail, the job fails and can be rerun. GHCR updates tags per image, not atomically across two packages; wait for the full release workflow before updating, or use the release's version pin.
- The package-writing jobs authenticate with `GITHUB_TOKEN`. Public repository visibility does not grant anonymous GHCR pulls: configure package visibility separately or use a read-only registry credential on the deployment host.
