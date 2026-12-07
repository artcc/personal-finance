# Personal MCP access

My account → Integrations (`/settings/integrations`) manages one personal credential per user. Access starts disabled. Activation defaults to read-only; opting into writes grants the financial tools listed below. All clients using that token share the same access. A model provider may receive the data its client reads.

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

`tools/list` supplies exact names, descriptions and input schemas for the current access level; `tools/call` enforces that same set. All tools derive the owner and currency server-side. Money uses exact integer-string minor units. Dates and months use the planning calendar. Financial errors return safe domain codes. Use the original expected version when retrying a movement: a stale version cannot record a second movement. If a create request has an unknown outcome, inspect the records before deciding to create again.

| Area | Read-only access | Additional write access |
| --- | --- | --- |
| Workspace and history | Current date, month, currency and paged financial events | Set the currency of an empty workspace |
| Accounts and spaces | Search destinations and preview archival impact | Create, edit and archive |
| Income and commitments | Search, read revisions, preview income, salary terms and scheduled commitments | Create, revise and archive recurring sources, one-off income and commitments |
| Monthly plans | Overview without generation, saved plans, trend, revision history and refresh preview | Generate, override or restore a line, allocate, save suggestions, refresh, close and reopen |
| Financing | List and inspect debt and balance history | Create, edit, record debt balances and archive |
| Investments | Positions, opening estimates, movement and valuation history | Create, edit, record/correct/void movements, record valuations and archive |
| Record lifecycle | — | Delete one eligible unused financial record under existing relationship and version checks |

Try “How much should I set aside in each space this month?” or “Compare my last two reported debt balances.” Writes record facts or plans; they do not execute bank transfers. Identity, grant administration, bulk export/import, workspace replacement and erasure remain web operations.
