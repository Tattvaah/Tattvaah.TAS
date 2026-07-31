# Backend

Fastify + PostgreSQL, TypeScript throughout. No ORM: SQL is written directly, so what runs
against the database is visible in the file you are reading.

## Running it

```bash
docker compose up --build      # db + api + web
# web  http://localhost:5173
# api  http://localhost:8080/healthz
```

Or the API alone:

```bash
cd server && cp .env.example .env
npm install && npm run migrate && npm run seed && npm run dev
```

Sign in with `demo@happiestminds.com` / `Demonstration2026`.

## Layout

```
server/src/
  config/      environment validated at boot; refuses unsafe production settings
  db/          pool (tenant-scoped), migration runner, schema, seed
  lib/         errors, logger, jwt, argon2, audit, ids, pagination
  middleware/  correlation id, error handler, auth + RBAC, idempotency
  modules/     engine (pure) · auth · roles · workspace · health
  jobs/        durable queue, handlers, scheduler
  ai/ email/ storage/   provider abstractions
```

## Decisions worth knowing

**Tenant isolation is enforced by the database.** Every connection sets `app.current_org`, and
row-level security policies mean a forgotten `WHERE` clause cannot leak another customer's
rows. `npm run check:rls` fails the build if a new table with `org_id` has neither a policy
nor a documented exemption.

**The engine is pure.** `modules/engine.ts` has no database and no network. Given the same
signals and outcomes it always produces the same health, cause and recommendations, and every
recommendation stores the numbers it came from in `basis`. That is what makes a suggestion
defensible in a room six months later.

**Derived state is computed, never typed in.** Health and hiring accuracy are recalculated
from signals and graded outcomes whenever something changes. Even the demonstration data is
seeded as raw signals and outcomes, then run through the engine — if the engine were wrong,
the demo would look wrong.

**History is append-only.** `role_versions` snapshots the role before every accepted change.
`audit_logs` has database triggers that reject `UPDATE` and `DELETE` outright.

**Jobs live in Postgres.** `SKIP LOCKED` lets several workers claim different rows safely,
retries back off exponentially, and anything that exhausts them lands in `dead_letters` rather
than vanishing. One less service to run.

**Refresh-token rotation with reuse detection.** A token presented twice means it was copied;
the whole session family is revoked.

## What still needs credentials

| Area | Without credentials | To enable |
| --- | --- | --- |
| Email | `EMAIL_DRIVER=log` writes messages to stdout; every flow completes | Set `EMAIL_DRIVER=resend` + `RESEND_API_KEY` |
| Storage | `STORAGE_DRIVER=local` writes to disk | Set the driver and install its SDK — the file names the package |
| AI | `AI_DRIVER=disabled` returns an explicit *unavailable*, never invented text | Set the driver + its API key |

SMTP, SES, S3, Azure and GCS deliberately throw a message naming the package to install
rather than failing silently. Dropping a customer's document or their password-reset email
without telling anyone would be worse than an error.

## Not built

SSO/SAML/SCIM · billing · OpenTelemetry export (correlation ids and structured logs are in
place; the exporter is not) · read replicas · Redis cache. See `docs/roadmap.md`.
