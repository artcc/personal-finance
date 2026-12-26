# Personal MCP access

My account → Integrations (`/settings/integrations`) manages one personal credential per user. Access starts disabled. Activation defaults to read-only; opting into writes grants the financial tools listed below. All clients using that token share the same access. A model provider may receive the data its client reads.

## CoinMarketCap server configuration

The Integrations page reports whether the API server has a CoinMarketCap API key configured. This is installation-wide configuration, shared by all accounts; users cannot enter, retrieve or replace the key in the web interface. Set the optional `COINMARKETCAP_API_KEY` variable in the operator's environment and recreate the API service. Keep the key out of source control and browser configuration. This status only reports whether a value is present; it does not validate the key. Read-only quote requests are exposed separately through the Investments API. See the [market-data specification](market-data.md) for the quote contract.

`GET /api/v1/integrations/coinmarketcap` is session-authenticated and returns only `{ "configured": boolean }`. It reports whether the environment variable is non-empty; it does not validate the key with CoinMarketCap or make an upstream request. See [deployment configuration](release-images.md) for the variable.

## How a tool call works

The [MCP endpoint](../apps/api/src/modules/mcp/endpoint.ts) runs inside the existing API process and uses the same port. The web interface manages the token; the agent sends MCP requests directly to `/api/v1/mcp`.

1. For each request, the [credential lookup](../apps/api/src/modules/identity/infrastructure/mcp-access.ts) checks the token digest, updates its last-use timestamp and returns the owner, workspace currency and write permission. The agent does not supply a user ID.
2. `tools/list` exposes only the tools available to that token. `tools/call` checks the same list before dispatch: calling a write tool by name with a read-only token returns `Unknown tool`. Each [tool definition](../apps/api/src/modules/mcp/tool.ts) uses the same schema to describe its inputs to clients and validate them on the server.
3. Financial operations use the existing application services with the authenticated owner and currency. For example, `get_month_overview` reads a projection without saving a plan; `generate_plan` requires write access. Version checks and transaction boundaries apply just as they do in the web interface.
4. A successful call returns a text content item containing JSON. A rejected financial operation sets `isError` and returns a domain code; an unexpected tool failure returns `INTERNAL_ERROR` without internal details. Clients must inspect the tool result even when HTTP succeeds.

## Credential lifecycle

- Session-authenticated `GET /api/v1/integrations/mcp` returns the public grant ID, write permission, creation and last-use timestamps. While disabled the ID and timestamps are null.
- `POST` to the same route with `{"write":false}` or `{"write":true}` requires web Origin, JSON and CSRF. It returns the ID and personal token once. Concurrent activation cannot replace an existing grant. Only the SHA-256 digest of the random 256-bit secret is persisted.
- `DELETE /api/v1/integrations/mcp/{id}` requires the same user's session, Origin and CSRF. A stale ID cannot disable a newer grant. Disabling access rejects subsequent requests, including on an already configured client. An operation already authorised may finish.
- No periodic rotation or expiry. To change permission or recover a lost secret, disable and activate again. Logout leaves access active. Password recovery and account deletion revoke access. Financial ZIP/JSON exports, restores and workspace clearing never contain or transfer credentials.

## Connecting a client

Use the installation's HTTPS `/api/v1/mcp` endpoint (loopback HTTP for development) with Streamable HTTP and `Authorization: Bearer <personal token>`. Clients must be able to reach the installation and configure a header. OAuth discovery and standalone SSE subscriptions are not supported. Each POST authenticates independently; the transport does not issue session IDs. If a browser supplies `Origin`, it must match `APP_ORIGIN`. Cookies do not grant MCP access and bearer tokens do not authenticate the browser API.

Set `PERSONAL_FINANCE_MCP_TOKEN` in the client process environment. Replace the example URL (`https://localhost_or_ip_server/api/v1/mcp`) with the server URL shown in Integrations. For other MCP clients, consult their documentation for remote Streamable HTTP servers and bearer-token headers.

For [Claude Code (Anthropic)](https://code.claude.com/docs/en/mcp#environment-variable-expansion-in-mcp-json), add this to `.mcp.json` at the project root:

```json
{
  "mcpServers": {
    "personal-finance": {
      "type": "http",
      "url": "https://localhost_or_ip_server/api/v1/mcp",
      "headers": { "Authorization": "Bearer ${PERSONAL_FINANCE_MCP_TOKEN}" }
    }
  }
}
```

For Codex (OpenAI), add this to `config.toml`:

```toml
[mcp_servers.personal-finance]
url = "https://localhost_or_ip_server/api/v1/mcp"
bearer_token_env_var = "PERSONAL_FINANCE_MCP_TOKEN"
```

For OpenCode, add this to `opencode.jsonc`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "personal-finance": {
        "type": "remote",
        "protocol": "legacy",
        "url": "https://localhost_or_ip_server/api/v1/mcp",
        "oauth": false,
        "headers": { "Authorization": "Bearer {env:PERSONAL_FINANCE_MCP_TOKEN}" }
      }
    }
  }
}
```

## Financial capabilities

Money uses exact integer-string minor units. Dates and months use the planning calendar. Use the original expected version when retrying a movement: a stale version cannot record a second movement. If a create request has an unknown outcome, inspect the records before deciding to create again.

| Area | Read-only access | Additional write access |
| --- | --- | --- |
| Workspace and history | Current date, month, currency and paged financial events | Set the currency of an empty workspace |
| Accounts and spaces | Search destinations and preview archival impact | Create, edit and archive |
| Income and commitments | Search, read revisions, preview income, salary terms and scheduled commitments | Create, revise and archive recurring sources, one-off income and commitments |
| Monthly plans | Overview with total expenses, distinct recorded expense categories and availability after recorded spending, without generation; saved plans, trend, revision history and refresh preview | Generate, override or restore a line, allocate, save suggestions, refresh, close and reopen |
| Recorded expenses | `list_expenses`: paginated records by spending date, newest first and undated last, and the full month's actual spending | `create_expense`, `edit_expense`, `delete_expense`; optional `date` must fall within the original month and cannot be in the future. Omitting it on edit preserves the date. Edits and deletion require the observed version |
| Financing | List and inspect debt and balance history | Create, edit, record debt balances and archive |
| Investments | Positions with the weighted average price per unit of recorded purchases, opening estimates, movement and valuation history | Create, edit, record/correct/void dated movements, record valuations and archive |
| Record lifecycle | — | Delete one eligible unused financial record under existing relationship and version checks |

`list_income` accepts `kind: "other"`. Use the [other income definition](income.md) with `netAmount` in `preview_income`, `create_income` and `revise_income`. For writes use `recurrence: "once"` for a single receipt or `"monthly"` for recurring income, adding `input.annualReceiptMonth` for annual receipts. Preview and list require only read access.

Try “How much should I set aside in each space this month?” or “Compare my last two reported debt balances.” Writes record facts or plans; they do not execute bank transfers. Identity, grant administration, bulk export/import, workspace replacement and erasure remain web operations.
