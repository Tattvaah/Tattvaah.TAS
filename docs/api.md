# API reference

Base path `/v1`. JSON in, JSON out. Every response carries `x-correlation-id`; quote it in
any support conversation and it will appear in the logs, the audit trail and any AI call the
request made.

## Authentication

Two tokens. A short-lived **access token** (15 min) goes in `Authorization: Bearer …` and is
held in memory by the client. A long-lived **refresh token** is an HTTP-only, `SameSite=Lax`
cookie the browser sends automatically — it is never readable by JavaScript.

Refresh tokens **rotate**: each use issues a new one and marks the old one spent. Presenting a
spent token means it was copied, so the entire session family is revoked immediately.

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/v1/auth/register` | Creates a user, an organisation and an owner membership |
| POST | `/v1/auth/login` | `rememberMe` extends the refresh cookie to 30 days |
| POST | `/v1/auth/refresh` | Cookie only. Rotates. |
| POST | `/v1/auth/logout` | Revokes the current session |
| GET | `/v1/auth/me` | Current user, active organisation, all memberships |
| POST | `/v1/auth/switch-org` | Re-issues an access token scoped to another workspace |
| GET/DELETE | `/v1/auth/sessions[/:id]` | List and revoke devices |
| POST | `/v1/auth/password-reset/request` | Always 200 — never reveals whether an account exists |
| POST | `/v1/auth/password-reset/confirm` | Revokes every session on success |
| POST | `/v1/auth/verify-email` | |

Login is rate-limited (`AUTH_RATE_LIMIT_MAX`, default 10/min) and an account locks for 15
minutes after 8 failures.

## Roles

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/v1/roles` | `search`, `health`, `limit`, `offset`. Sorted so attention comes first |
| POST | `/v1/roles` | Manager and above |
| GET | `/v1/roles/:roleId` | Demands, constraints, checks, accuracy, trend |
| GET | `/v1/roles/:roleId/timeline` `…/evidence` `…/documents` `…/reviews` `…/versions` `…/comments` | |
| GET | `/v1/roles/:roleId/recommendations` | |
| GET | `/v1/roles/:roleId/approvals` | |
| GET | `/v1/roles/:roleId/hiring` | Checks with accuracy, decisions, predicted vs actual |
| POST | `/v1/roles/:roleId/checks/:checkId/retire` | **Refused** below 5 graded outcomes |
| POST | `/v1/roles/:roleId/changes` | Runs the signal gate; schedules the follow-up |
| POST | `/v1/roles/:roleId/comments` | |

## Workspace

`/v1/org`, `/v1/org/members`, `/v1/org/invitations`, `/v1/triggers`,
`/v1/triggers/:id/defer`, `/v1/recommendations/:id/decision`, `/v1/approvals`,
`/v1/approvals/:id/decision`, `/v1/notifications` (+ `/:id/read`, `/read-all`),
`/v1/safeguards`, `/v1/search`, `/v1/audit` (admin only).

## Health

`/livez` (process), `/readyz` (accepting traffic), `/healthz` (dependency detail). The first
two are exempt from rate limiting.

## Conventions

**Errors** are always the same shape:

```json
{ "error": { "code": "declined", "message": "…", "details": {} }, "correlationId": "a1b2" }
```

`400` validation · `401` sign in · `403` permission · `404` missing · `409` conflict or
concurrent edit · `422` **declined by a rule of the method** · `429` rate limited · `503`
dependency unavailable.

**Idempotency.** Send `Idempotency-Key` on any POST that changes something. The first
response is stored and replayed for a repeat with the same body; a repeat with a *different*
body is a `409`. This is what makes a double-tapped "Approve" safe.

**Optimistic locking.** Reads return `lockVersion`; send `expectedVersion` on a write and a
stale value returns `409` rather than silently overwriting a colleague.

**Rules that refuse.** Two are enforced server-side and produce `422`:

- A hiring check cannot be retired until at least 5 hires have a recorded outcome.
- A change must pass the signal gate — evidenced, consequential, above the noise floor, and
  from three independent sources.

Both write a row to `declined_changes`, which is what `/v1/safeguards` shows.

**Separation of duties.** Whoever raises an approval cannot decide it.
