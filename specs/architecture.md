# Application architecture

The pnpm workspace contains one [NestJS/Fastify API](../apps/api/src), one [React/Vite web app](../apps/web/src) and a [typed HTTP client](../packages/api-client). The API uses Prisma and PostgreSQL. In Compose, Nginx serves the web build and proxies `/api/` to the API on the same origin.

## Boundaries

- Identity owns credentials, sessions, personal MCP access and recovery. The authenticated browser session or [MCP credential](integrations.md) supplies the user and currency for financial operations. Ownership checks also apply to related accounts, spaces, sources, plans and asset records.
- Financial controllers parse requests and call application services. Domain functions calculate results from explicit inputs. Infrastructure adapters query and persist data; domain calculations do not depend on the database or the web.
- A source retains its identity across effective-dated revisions. A monthly plan stores the inputs, labels, amounts and revision identifiers used to make it. Financing and investment links refer to commitment sources rather than introducing additional charges.
- Financial writes serialize operations for the same workspace using a database transaction and user-row lock. Version checks detect stale edits. Mutations with financial audit events commit the change and event together. The [Prisma schema and migrations](../apps/api/prisma) define persistence constraints, including ownership relationships.

## HTTP and client

Controllers are mounted under `/api/v1`. The web uses the typed client and TanStack Query for remote state. The API generates OpenAPI from the application; the client declarations are generated from that document. Development also serves `/api/openapi.json`. Change the controller, DTO and validation rules together, rather than editing generated declarations.

Handled errors have the shape `{ "error": { "code": "...", "requestId": "..." } }`. The web maps codes to localized text. Health liveness does not need a database query; readiness checks database availability. See [authentication](authentication.md) for cookie, origin and CSRF requirements.

## Money and calendar

- The wire representation of money is `{ "currency": "EUR", "minorUnits": "1234" }` for EUR 12.34. All supported currencies (EUR, USD, GBP, PLN and SEK) use 100 minor units per major unit. The currency must match the workspace. `minorUnits` is a canonical integer string bounded in magnitude by `999999999999999`. Negative results are valid where the domain permits them.
- Quantities and rates are plain decimal strings with up to 12 integer digits and eight fractional digits. Percentage rates are fractions between 0 and 1. The [money functions](../apps/api/src/shared/domain/money.ts) use integer arithmetic and round ties away from zero when converting to cents.
- Read-only section totals for income, financing, payments, recorded expenses and investments use the same currency and integer-string representation, but their sums may exceed the individual amount limit.
- `YYYY-MM` identifies a planning month; `YYYY-MM-DD` identifies a calendar date. Audit timestamps represent instants. The server supplies the current month and date using `PLANNING_TIME_ZONE` (default `Europe/Madrid`), independently of browser language and number formatting.
