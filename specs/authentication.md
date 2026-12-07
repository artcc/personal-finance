# Registration, Authentication, and Private Sessions

Implementation: [identity module](../apps/api/src/modules/identity), [HTTP configuration](../apps/api/src/bootstrap.ts) and [authentication screens](../apps/web/src/features/auth).

## User journeys

1. Register with display name, email, password, and client-side password confirmation.
2. Sign in with email/password and enter the private application shell.
3. Reload or open another private route with the existing session.
4. Review active sessions and revoke one or all of the current user's sessions.
5. Log out and return to the access page without retaining private query data.
6. Verify mailbox ownership in Security settings and recover a password by email when SMTP is enabled, or use the operator command.
7. Permanently delete the signed-in account under Security → Your account, below mailbox verification. The confirmation dialog requires the current password. Success removes the workspace, credentials and all sessions in one transaction, clears the cookie and returns the browser to sign-in. A wrong password leaves the workspace and sessions intact.
8. Under Profile, edit the display name and add, replace or remove a profile photo. The sign-in email is read-only. Successful changes are reflected in the current session without signing out other devices. The photo belongs to the identity and is excluded from financial exports and workspace replacement.

## Data model

- `User`: independent workspace identity and currency.
- `Credential`: one per user; unique normalized email, display name, encoded password hash, credential version, audit timestamps.
- `Session`: UUID, user credential relation, unique token digest, random CSRF token, credential-version snapshot, creation/last-seen/idle/absolute expiry, optional revocation timestamp.

The browser receives public identity/session DTOs only. Password hashes, token digests, and database internals are never returned. Every session operation is scoped to the authenticated user.

## Registration and password rules

- Trim/lowercase email; maximum 254 characters and valid email syntax. Do not transform the password.
- Trim display name, requiring 1–80 characters.
- Password length: 12–128 characters; permit spaces and Unicode; no arbitrary character-class requirements.
- Confirmation is checked in the web form; the API accepts only the password itself.
- Account creation and its credential are atomic; normalized email uniqueness is enforced in PostgreSQL, including concurrent registration.
- An existing email produces the generic code `REGISTRATION_FAILED`, not account details. Invalid login uses `INVALID_CREDENTIALS` whether the account is missing or the password is wrong.
- Verify a fixed dummy hash for an unknown account to avoid the simple missing-user timing shortcut.
- Use scrypt with `N=131072`, `r=8`, `p=1`, a 16-byte random salt, 64-byte derived key, and 256 MiB maximum memory. Limit concurrent hashing work to two operations per API process.

## Sessions

- Session tokens contain 32 random bytes encoded as base64url; only SHA-256 digests are persisted.
- Issue a fresh session after successful registration/login. Authentication never accepts a caller-chosen token.
- New sessions expire 30 days after issue. Each authenticated request renews the 7-day inactivity window, up to the session's original absolute expiry. Existing sessions keep their stored deadlines until their next authenticated request; expired sessions cannot be renewed.
- Persist and check a credential-version snapshot so an old-password login racing a reset cannot authorize a new valid session afterward.
- Production cookie: `__Host-pf_session`, `Secure`, `HttpOnly`, `SameSite=Strict`, `Path=/`, no domain attribute. Development/test use a separate unprefixed cookie without `Secure` for loopback HTTP.
- Revocation and expiry are enforced on the API, not only by cookie expiry or frontend state.
- On a fresh visit to sign-in, registration or a private route, show neutral loading feedback until the session check finishes. Show neither access-page content nor private navigation during this check. A valid session opens the workspace; a failed connection offers a neutral retry.
- A failed background session refresh keeps the already open workspace and its forms mounted, with an inline retry. A confirmed unauthorized response still clears private data immediately. Password recovery links remain accessible independently of this check.
- On invalid/expired authentication, return `AUTH_REQUIRED`. The frontend clears private query state and redirects to login.
- Login/logout must update the existing observed session query rather than remove it from the cache and create a new instance. Keep mounted route guards subscribed while discarding other private queries and mutation data; propagate the change to other tabs.
- A replacement session detected by revalidation or announced by another tab also clears cached private query and mutation data.
- Session cleanup deletes only expired or revoked rows through an explicit operator command. Do not add a queue or scheduler.

## Origin, CSRF, and abuse controls

- `APP_ORIGIN` is a single canonical origin. Production requires HTTPS; development/test allow loopback HTTP.
- Mutations require the exact configured `Origin`. The content type must be `application/json` except for DELETE requests. Missing or mismatched origins are rejected.
- Authenticated mutations require `X-CSRF-Token` matching the current session's random token, compared in constant time.
- GET session returns the CSRF token only to a browser already presenting its session cookie. Do not enable cross-origin credentialed API access.
- Access responses use `Cache-Control: no-store`.
- Registration: at most 10 requests per IP per hour; login: 10 requests per IP per 15 minutes. Native hashing concurrency is separately bounded.
- The single-process rate limiter resets on process restart. Keep this limitation explicit; no distributed guarantee is claimed.
- `TRUST_PROXY` defaults to false. An explicit comma-separated list of trusted proxy addresses/CIDRs is the only supported opt-in; do not accept `true` as trust-all.
- Keep credentials/cookies/CSRF tokens out of operational logs and URLs.

## HTTP contract

| Method / path | Access | Result |
| --- | --- | --- |
| `POST /api/v1/auth/register` | Public; Origin, JSON, rate limit | Create account and issue session cookie; public session DTO |
| `POST /api/v1/auth/login` | Public; Origin, JSON, rate limit | Authenticate and issue new session cookie; public session DTO |
| `GET /api/v1/auth/recovery` | Public | Whether email recovery is enabled |
| `POST /api/v1/auth/request-verification` | Session, Origin, JSON, CSRF, rate limit | Request a code for the session's own address |
| `POST /api/v1/auth/verify-email` | Session, Origin, JSON, CSRF, rate limit | Consume the code and mark that mailbox verified |
| `POST /api/v1/auth/forgot-password` | Public; Origin, JSON, rate limit | Generic 204 for valid requests, including unknown and unverified addresses |
| `POST /api/v1/auth/reset-password` | Public; Origin, JSON, rate limit | Consume a valid reset token, replace the password and revoke sessions |
| `GET /api/v1/auth/session` | Authenticated | Current user, session expiry, and CSRF token |
| `PATCH /api/v1/auth/profile` | Session, Origin, JSON, CSRF | Update the current user's `displayName` and/or `photo` in one write; 204 on success, 422 on invalid input, including an empty object or unknown fields. Omitted fields are preserved. |
| `GET /api/v1/auth/sessions` | Authenticated | Current user's active sessions only |
| `DELETE /api/v1/auth/sessions/{id}` | Authenticated; Origin and CSRF | Revoke only a session belonging to this user; 404 otherwise |
| `POST /api/v1/auth/logout` | Authenticated; Origin, JSON, CSRF | Revoke current session and clear cookie |
| `POST /api/v1/auth/logout-all` | Authenticated; Origin, JSON, CSRF | Revoke all sessions for the current user and clear cookie |

Health endpoints remain public and contain no financial data. Controllers require authentication unless explicitly marked public. Financial operations also check resource ownership.

The separate [MCP transport](integrations.md) authenticates every request with a personal bearer token, never a browser cookie. Browser sessions manage that credential. Both password recovery paths invalidate it in the password-reset transaction; signing out does not.

Registration and profile edits reject display names containing NUL or unpaired UTF-16 surrogates with 422. The public session DTO includes `user.photo`, initially null. Uploads use the same validated static PNG thumbnails as account images (base64, up to 96 × 96 pixels and 65,536 encoded characters); sending null removes the photo. The browser accepts PNG, JPEG or WebP up to 4 MiB and converts the image locally before upload.

## Recovery

`auth:reset-password` remains available for an existing normalized email without a verified mailbox or SMTP. It accepts a new password through hidden terminal input or standard input, not a command-line password argument. Both recovery paths clear outstanding tokens, update the password hash/version and revoke only the target user's sessions in one transaction.

Verification and reset use a 32-byte random token stored as a SHA-256 digest on the credential. An unverified account can only use its code in an authenticated verification request; verified accounts can only use tokens for reset. Tokens expire after one hour, are replaced on resend (once per five minutes per account) and are consumed with a conditional database write. Reset links carry the token in a URL fragment; opening a link does not consume it. Recovery routes limit each operation to 10 attempts per IP per 15 minutes. An installation with mail disabled retains operator recovery only.

Verification and reset emails share a lightweight HTML layout with a plain-text alternative. Both requests require `locale`, one of the ten [interface locales](interface.md). The web sends the active language at the time of the request, including when it is detected automatically before sign-in. The subject, instructions and actions use that language in both message formats. Verification displays a copyable code. The reset email includes an action button and the same visible URL for manual use. Neither message needs remote images or fonts.

## Error codes

`INVALID_AUTH_INPUT`, `INVALID_CREDENTIALS`, `REGISTRATION_FAILED`, `AUTH_REQUIRED`, `ORIGIN_REJECTED`, `CSRF_REJECTED`, `AUTH_RATE_LIMITED`, `AUTH_BUSY`, `SESSION_NOT_FOUND`.

HTTP status: invalid fields or `INVALID_MAIL_TOKEN` 422; authentication 401; Origin/CSRF or `RECOVERY_DISABLED` 403; out-of-scope session 404; registration conflict 409; throttling/hashing capacity 429. Unexpected infrastructure errors use the safe 500 envelope. The web localizes the public error code in the active interface language.

## Acceptance coverage

- Registration creates two independent users; simultaneous duplicate emails cannot create duplicate credentials.
- Login succeeds only with valid credentials; unknown email and bad password share the public error contract.
- Cookies have appropriate production/development flags and session tokens are absent from persisted records.
- Tampered, expired, idle-expired, revoked, and credential-version-stale sessions cannot authenticate.
- Origin and CSRF violations are rejected; a valid same-origin logout succeeds.
- User B cannot list or revoke user A's sessions, even with a known UUID.
- Logout-all and password recovery affect only the current/targeted account.
- Reloading preserves a valid session; logging out clears private cache and protects direct private-route navigation.
- A delayed unauthorized response from a previous session must not clear a newer session. Switching users also discards open private forms.
- A confirmed profile edit updates the current session even if the subsequent refresh fails. An edit finishing after a session switch must not change the replacement session.
- Register/login forms retain non-secret input after errors, clear passwords on success, support password managers, keyboard access, and mobile layouts.

Code issuance precedes SMTP delivery. An immediate verification resend can therefore return 204 without sending a second message, including after a delivery failure. The public forgot-password flow does not disclose whether the address is eligible. See [account recovery configuration](development.md#account-recovery).
