# TAS One Role — Architectural Handover

**For the person taking ownership of this platform.**
106 source files · ~10,853 lines · two deployable applications.

---

## Read this first: the system is not yet connected

Before anything else, you need one fact that changes how you read everything below.

**The web application and the API do not talk to each other yet.**

- `server/` is a complete API: Postgres, sessions, RBAC, the engine, jobs. It runs.
- `src/` is a complete web app. It runs.
- `src/services/http.ts` is a finished API client — **and nothing imports it.**
- Every page reads from `src/store/db.ts`, a browser-local store.
- `src/auth/AuthContext.tsx` does its own password hashing in the browser. It never calls `/v1/auth/login`.

So today you have two working halves and a gap between them. Closing that gap is your first
project, and Part 12 walks it through step by step. Everything else in this document is
accurate; just hold this in mind whenever you read "the frontend calls…" — today it doesn't,
but the shape is built and the seam is deliberate.

Why it ended up this way: the API was built last and the rewiring is a large, careful change
best done with the ability to actually run both processes. Doing it half-way would have left
you with something that looks connected and isn't, which is worse.

---

## Contents

1. [High-level architecture](#part-1--high-level-architecture)
2. [Repository tour](#part-2--repository-tour)
3. [The files that matter](#part-3--the-files-that-matter)
4. [Startup: what actually happens](#part-4--startup-what-actually-happens)
5. [Data flow: following one number](#part-5--data-flow-following-one-number)
6. [The database](#part-6--the-database)
7. [Authentication and tenancy](#part-7--authentication-and-tenancy)
8. [The API](#part-8--the-api)
9. [AI](#part-9--ai)
10. [Where the methodology lives](#part-10--where-the-methodology-lives)
11. [Shipping methodology v2](#part-11--shipping-methodology-v2)
12. [Adding a feature](#part-12--adding-a-feature)
13. [Deployment](#part-13--deployment)
14. [Operations](#part-14--operations)
15. [Scaling](#part-15--scaling)
16. [Codebase map](#part-16--codebase-map)
17. [The 50 files that matter most](#part-17--the-50-files-that-matter-most)
18. [Things you must never do](#part-18--things-you-must-never-do)
19. [If I were leaving tomorrow](#part-19--if-i-were-leaving-tomorrow)

---

## Part 1 — High-level architecture

### The one-sentence version

A React SPA talks to a Fastify API over REST; the API owns a PostgreSQL database that
enforces tenant isolation itself; a pure TypeScript engine turns raw measurements into role
health and recommendations; background workers keep that fresh and raise things that need a
human.

### The shape

```
┌─────────────────────────────────────────────────────────────────────┐
│  BROWSER                                                            │
│                                                                     │
│  React SPA (Vite build → static files)                              │
│   · pages/          answer-first screens                            │
│   · components/ui/  design system                                   │
│   · store/          ← TODAY: browser-local data (to be replaced)    │
│   · services/http   ← the API client, written but unwired           │
└───────────────────────────────┬─────────────────────────────────────┘
                                │  HTTPS · Bearer access token
                                │  HTTP-only refresh cookie
┌───────────────────────────────▼─────────────────────────────────────┐
│  API  (Fastify, Node 20, TypeScript)                                │
│                                                                     │
│  middleware:  correlation-id → helmet/cors → rate-limit             │
│               → auth (JWT + session check) → RBAC → idempotency     │
│                                                                     │
│  modules:     auth.routes    roles.routes    workspace.routes       │
│                     │              │                │               │
│                     └──────────────┴────────────────┘               │
│                                    │                                │
│                            roles.service.ts                         │
│                          (orchestration, SQL)                       │
│                                    │                                │
│                             engine.ts  ◄── PURE. No I/O.            │
│                          (health · grading · rules)                 │
│                                                                     │
│  jobs:        queue (Postgres) → handlers → scheduler               │
│  adapters:    ai/   email/   storage/                               │
└───────────────────────────────┬─────────────────────────────────────┘
                                │  pg pool, one tenant per connection
┌───────────────────────────────▼─────────────────────────────────────┐
│  PostgreSQL 16                                                      │
│   · 35 tables, 5 migrations                                         │
│   · ROW-LEVEL SECURITY: app.current_org scopes every connection     │
│   · append-only audit_logs (triggers reject UPDATE/DELETE)          │
│   · jobs table doubles as the queue (SKIP LOCKED)                   │
└─────────────────────────────────────────────────────────────────────┘

External, all optional, all behind an adapter:
   AI provider (Anthropic · OpenAI · Gemini · Azure)  → ai/index.ts
   Email       (Resend · SendGrid · SMTP · SES)       → email/index.ts
   Storage     (local · S3 · Azure · GCS)             → storage/index.ts
```

### Why this shape

**A monolith API, not microservices.** At your scale, service boundaries cost more than they
buy: distributed transactions, version skew, five deploys to ship one feature. The module
folders are the seams. If `jobs/` ever needs to scale independently, it extracts cleanly
because it already talks to the database and nothing else.

**No ORM.** Every query is visible SQL. When something is slow you read the query; you do not
reverse-engineer what a query builder emitted. The cost is that you write more; the benefit is
that nothing is hidden.

**A pure engine.** `engine.ts` has no database, no network, no clock dependency. That is the
single most valuable design decision in the repository — see Part 10.

**Postgres as the queue.** One fewer service to run, monitor and pay for. `SKIP LOCKED` gives
you safe concurrent claiming. You would move to Redis/SQS somewhere north of a few hundred
jobs per second; you are nowhere near that.

---

## Part 2 — Repository tour

```
tas-one-role/
├── src/              THE WEB APP
├── server/           THE API
├── docs/             what you are reading
├── nginx/            SPA serving config for the Docker path
├── docker-compose.yml  db + api + web, one command
└── render.yaml       static-site blueprint for the web app
```

### `src/` — the web application

| Folder | Responsibility | Talks to |
| --- | --- | --- |
| `pages/` | One file per route. Every page opens with `PageHeader` (the answer), then evidence. | `store/`, `components/` |
| `components/ui/` | The design system. Generic, no domain knowledge. | nothing above it |
| `components/layout/` | The shell: sidebar, tab bar, top bar, page header. | `constants/nav`, `auth` |
| `store/` | Browser-local persistence + seed. **This is what the API replaces.** | nothing |
| `services/` | `api.ts` (mutations against the store) and `http.ts` (the API client, unwired) | `store/` |
| `auth/` | Sign-in, session, protected routes. Currently browser-local. | `store/` |
| `theme/` | Light/dark by swapping CSS variables. | nothing |
| `contexts/` | Toast, the guided-change sheet. Cross-cutting UI state. | nothing |
| `hooks/` | `useFocusTrap`, `useBadges`, `useDocumentTitle`. | `store/` |
| `types/` | The domain model as TypeScript. | nothing |

**The rule that keeps this clean:** `components/ui/` must never import from `pages/`,
`store/` or `services/`. If a UI component needs data, it takes it as a prop. Break this and
the design system stops being reusable.

### `server/` — the API

| Folder | Responsibility | Notes |
| --- | --- | --- |
| `config/` | Validate the environment at boot, or exit. | Refuses unsafe production settings |
| `db/` | Pool, migration runner, schema, seed. | The pool sets the tenant on every checkout |
| `lib/` | Errors, logger, JWT, Argon2, audit, ids, pagination. | Pure-ish utilities, no routes |
| `middleware/` | Correlation id, error handler, auth+RBAC, idempotency. | Ordering matters — see Part 4 |
| `modules/` | `engine.ts` + route files + `roles.service.ts`. | Where business logic lives |
| `jobs/` | Durable queue, handlers, scheduler. | Postgres-backed |
| `ai/` `email/` `storage/` | Provider adapters. | Each has a driver that needs no credentials |

**The layering:** routes validate and authorise → services orchestrate and write SQL →
the engine decides. Routes never contain business rules; the engine never touches the
database. When you are unsure where something goes, ask "would this be true with a different
database?" If yes, it belongs in the engine.

---

## Part 3 — The files that matter

Only the ones where understanding actually pays. Ranked list in Part 17.

### `server/src/modules/engine.ts` — 266 lines

**Why it exists.** Every judgement the product makes lives here: whether a role is healthy,
which of three things is causing drift, whether a hiring check can be trusted, whether a
proposed change is allowed.

**Why pure.** No database, no network, no `Date.now()` in the decision paths. That means: it
is trivially testable, it produces the same answer for the same inputs forever, and a
recommendation you made in March can be re-derived in September from the stored `basis`. If a
customer disputes a conclusion, you can reproduce it exactly.

**Who calls it.** `roles.service.ts` (recompute) and `roles.routes.ts` (the signal gate).

**If removed:** the product becomes a database with a nice interface. This *is* the product.

**How often you'll change it.** Whenever the methodology changes — see Part 11. Every change
needs a test and a version bump.

**Never** put an I/O call in this file. The moment it needs a database it stops being
reproducible.

### `server/src/db/pool.ts` — infrastructure, ~130 lines

Every query goes through here, and every connection gets `app.current_org` set before use and
cleared after. That single detail is what makes row-level security work. `withTransaction`
gives you atomicity; use it for anything multi-step.

**Never** bypass this with a raw `pg` client. You would silently lose tenant isolation.

### `server/src/middleware/auth.ts`

Verifies the JWT signature *and* re-checks the session row, so a revoked session dies
immediately rather than at token expiry. Also defines `atLeast()`, the role ranking that lets
a check say "manager or above" without enumerating.

**If removed:** every endpoint becomes public.

### `server/src/modules/roles.service.ts` — 428 lines

The orchestration layer. `recomputeRole()` is the important function: it pulls signals,
grades checks, calls the engine, writes the derived health back, and regenerates engine
recommendations while leaving human decisions alone. Anything that could change a role's
picture must call it inside the same transaction.

### `server/src/modules/auth.routes.ts` — 544 lines

The largest file, because authentication has many edge cases and each is handled explicitly:
lockout, timing equalisation, refresh rotation, reuse detection, session revocation on
password change. Read it once carefully; then change it rarely and never casually.

### `src/store/db.ts` and `src/store/useStore.ts`

The browser-local store, and the subscription hook. `useStore` has a comment explaining why
it subscribes to the *root* object and derives in `useMemo` — deriving inside `getSnapshot`
caused an infinite render loop that took out most screens. There is a regression test. Do not
"simplify" it back.

### `src/components/layout/PageHeader.tsx`

Small, but it enforces the product's central UX rule: every page states the answer before it
shows data. It also sets the document title. If you add a page, use it.

---

## Part 4 — Startup: what actually happens

### `npm install` (web)

Reads `package.json`, resolves the dependency tree, writes `node_modules` and — on first run
— `package-lock.json`. **Commit that lockfile.** Without it, CI and Docker resolve different
versions than you tested.

### `npm run dev` (web)

Vite starts an ESM dev server on 5173. No bundling: the browser requests modules and Vite
transforms them on demand, which is why it starts instantly. Tailwind scans the files listed
in `tailwind.config.js` `content` and generates only the classes you used. HMR patches
modules in place.

### `npm run build` (web)

Rollup bundles for production. `App.tsx` uses `React.lazy`, so each page becomes its own
chunk; `vite.config.ts` additionally splits React and the router into a long-lived vendor
chunk. Output is hashed files in `dist/`. **The build does not type-check** — that is
`npm run typecheck`, deliberately separate so a stray annotation cannot break a deploy.

### `npm run preview`

Serves `dist/` on 4173. This is the closest local approximation to production; use it before
shipping anything layout-sensitive.

### The API booting (`server/src/server.ts`)

Order matters, and it is deliberate:

1. **`config/index.ts` runs at import.** Zod validates the environment. Invalid, or unsafe
   production defaults → `process.exit(1)` with a readable list. Fail at boot, not at 3am.
2. **`buildApp()`** registers plugins in a fixed order: correlation-id first (so every later
   log line has it), then helmet/cors, rate limit, error handler, auth, then routes.
3. **`migrateUp()`** takes a Postgres advisory lock, applies pending migrations in a
   transaction each, and verifies checksums. If a migration failed, the process exits — an
   API on a half-migrated schema is worse than an API that is down.
4. **Seed** if the database is empty and `SEED_DEMO=true`.
5. **Worker and scheduler start.**
6. **Listen**, then `markReady()` — `/readyz` only returns 200 after this, so a rolling
   deploy never routes traffic to an instance that cannot serve.

Shutdown reverses it: stop scheduling, stop claiming work, drain in-flight requests, close
the pool, with a 15-second hard timeout.

### Docker Compose

`db` starts with a healthcheck; `api` waits for `service_healthy`, then migrates and seeds
itself; `web` builds with `VITE_API_BASE_URL` baked in (Vite inlines env at *build* time —
this is why it is a build arg, not a runtime variable).

### Render

The web app is a static site: `npm install && npm run build`, publish `dist`, with a
`/* → /index.html` rewrite so client-side routes work on refresh. The API would be a separate
web service from `server/Dockerfile` plus a managed Postgres.

### Browser opens → sign-in → dashboard

1. `index.html` loads. An inline script reads the saved theme and sets `data-theme` **before
   first paint**, so there is no flash.
2. `main.tsx` mounts providers outside the router: Theme → Toast → Auth → UpdateSheet →
   Router → ErrorBoundary (keyed by pathname, so a caught error clears on navigation).
3. `AuthProvider` restores a session, then flips `ready`.
4. `ProtectedRoute` renders a "signing you in" state while `ready` is false — this prevents
   the flash of the sign-in page that would otherwise happen on every refresh.
5. No session → `/signin` with the intended path in router state, so you land where you meant
   to go after signing in.
6. Session → `AppShell` renders; the page's `useStore` subscribes; `PageHeader` states the
   answer.

---

## Part 5 — Data flow: following one number

Take the most important number in the product: **a role's health.** Here is its entire life.

### 1. It starts as a measurement

```sql
role_signals (role_id, measured_on, observed, expected)
```

`observed` is what the role produced this period; `expected` is what its people and
conditions should have produced. Both normalised 0–1. Today the seed writes these; in
production they come from delivery data via an integration.

**Health is never written by a human.** There is no endpoint that sets it.

### 2. Something happens

A hiring check is retired. A change is recorded. An approval is decided. A scheduled job
fires. Each of these calls `recomputeRole(client, orgId, roleId)` **inside the same
transaction** as the thing that triggered it.

### 3. The service gathers the inputs

`roles.service.ts` reads the signals, grades every check against its hiring decisions, counts
unresolved obstacles, counts recent exits, and checks whether demands changed recently.

### 4. The engine decides — and this is pure

```
assessHealth({ signals, checks, openFixConstraints, recentExits, demandsChangedRecently })
  → mean shortfall over the last 6 periods
  → least-squares slope of that shortfall
  → health:  gap ≥ 0.12 → drifting
             gap ≥ 0.06 → watch
             else        → healthy
  → likelyCause: obstacles or exits → conditions
                 demands moved      → reading
                 otherwise          → person
  → basis: { periods, meanGap, slope, openFixConstraints, recentExits, unreliableChecks }
```

`basis` is the receipt. It is stored, so the conclusion can be re-derived later.

### 5. It is written back, and recommendations regenerate

```sql
UPDATE roles SET health, likely_cause, summary, reason,
       last_checked_at = now(), lock_version = lock_version + 1
```

Then engine-origin *open* recommendations are deleted and regenerated. Anything a human
already accepted or dismissed is untouched — the engine may re-derive, but it does not
overrule a person.

### 6. It travels

```
GET /v1/roles/:id
  → roles.routes.ts (validate uuid, authorise)
  → getRole() reads role + demands + constraints + checks + signals
  → checks are graded on read too, so accuracy is never stale
  → JSON
```

### 7. It reaches the screen

Today: `useStore` subscribes to the local store; a mutation replaces the root object and
React re-renders only the components reading the changed slice.

After the rewiring: the same shape, with TanStack Query holding server state — the component
contracts do not change, which is the point of the service boundary.

### 8. It becomes a sentence

`HomePage` does not print "health: drifting". It prints **"One role needs you."** The
translation from computed state to human language happens in the page, using the `summary`
and `reason` the engine wrote. That is the product's whole surface philosophy: state the
answer, then show the evidence.

### Caching, persistence, synchronisation

- **Caching:** none in the API today, deliberately. Add it when you measure a need, not
  before. `lib/pagination.ts` uses keyset cursors so pagination stays correct under
  concurrent writes.
- **Persistence:** Postgres. Derived state is stored for speed but always recomputable, which
  means a bad deploy can be repaired by re-running `maintenance.reassess`.
- **Synchronisation:** optimistic locking via `lock_version`. Read it, send it back as
  `expectedVersion`, and a stale write gets 409 instead of silently clobbering a colleague.

---

## Part 6 — The database

35 tables (plus `schema_migrations`, created by the migration runner). Here is the map that matters.

### Identity and access (`001_init.sql`)

```
organizations ──┬── business_units
                ├── memberships ── users ──┬── sessions ── refresh_tokens
                ├── invitations            ├── password_resets
                └── api_keys               └── email_verifications
```

**`memberships` is the join that makes multi-tenancy work.** A person can belong to several
organisations with a different role in each. Access is never a property of the user; it is a
property of the membership.

**`sessions` + `refresh_tokens`.** One session per device. Refresh tokens rotate and chain via
`replaced_by`; a token presented twice means theft, and the whole family is revoked.

### The domain (`002_domain.sql`)

```
roles ──┬── role_versions      immutable snapshots, the history spine
        ├── demands            what the business needs
        ├── constraints        what gets in the way
        ├── hiring_checks ──── hiring_decisions   prediction vs outcome
        ├── role_signals       the measurements the engine reads
        ├── evidence           what conclusions rest on
        ├── timeline_events    the human-readable story
        ├── recommendations    engine or AI output, with basis
        ├── approvals          separation of duties
        ├── triggers           what needs a person
        ├── declined_changes   what the system refused, and why
        ├── role_documents · comments · role_reviews
        └── notifications      per user, not per org
```

**The critical tables:** `roles`, `role_signals`, `hiring_decisions`. Lose the first and you
lose the product; lose the other two and the engine has nothing to reason from.

**The historical tables** — never mutate these: `role_versions`, `timeline_events`,
`hiring_decisions`, `evidence`, `declined_changes`, `audit_logs`.

**The tables that drive AI:** `evidence`, `timeline_events`, `demands`, `constraints`. Those
are the context an AI feature would assemble from.

### Platform (`003_platform.sql`)

`audit_logs` (append-only, enforced by trigger), `ai_requests` (every call, cost included),
`prompt_versions`, `jobs` + `dead_letters`, `idempotency_keys`, `feature_flags`, `settings`.

### Constraints doing real work

- `CHECK ((status = 'pending') = (decided_at IS NULL))` on approvals — a decided approval
  without a timestamp is impossible.
- `CHECK (performed_strong IS NULL OR outcome_recorded_at IS NOT NULL)` — an outcome always
  has a date, so grading can never be backdated silently.
- Partial unique index on `triggers (org_id, dedupe_key) WHERE status = 'open'` — the
  scheduler cannot raise the same thing twice.
- `UNIQUE (role_id, version)` on `role_versions` — history cannot fork.

These are not decoration. They mean a bug in application code cannot produce impossible data.

### Row-level security (`004`, `005`)

Every connection sets `app.current_org`. Policies use
`current_org() IS NULL OR org_id = current_org()`. Four tables are deliberately exempt with
documented reasons (`sessions`, `jobs`, `idempotency_keys`, `feature_flags`), and
`npm run check:rls` fails the build if a new table with `org_id` gets neither a policy nor an
exemption.

### Indexes

Mostly partial (`WHERE deleted_at IS NULL`) so they stay small. `pg_trgm` on `roles.name`
powers search. The composite `(role_id, occurred_at DESC)` shapes match how timelines are
actually read.

---

## Part 7 — Authentication and tenancy

### Signing in

```
POST /v1/auth/login { email, password, rememberMe }
  ├─ no such user?  → still run an Argon2 verify against a dummy hash,
  │                    so response timing cannot reveal who has an account
  ├─ locked?        → 401 "try again in a few minutes" (8 failures → 15 min)
  ├─ wrong?         → increment failed_attempts, 401 with the same message
  └─ correct        → create session + refresh token
                    → set HTTP-only SameSite=Lax cookie (path /v1/auth)
                    → return a 15-minute access token in the body
```

### Why two tokens

The **access token** is short-lived and stateless, so the common path is fast. It lives in
JavaScript memory only — never `localStorage`, so an injected script cannot read it. The
**refresh token** is long-lived, opaque, stored hashed server-side, and delivered as an
HTTP-only cookie JavaScript cannot touch. Revocation is immediate because the auth middleware
re-checks the session row on every request.

### Rotation and theft detection

Each refresh issues a new token and marks the old one `used_at`. If a *used* token is ever
presented again, the only explanation is that it was copied — so the entire session family is
revoked and the user must sign in again. This is the mechanism that turns a stolen cookie
from a permanent compromise into a brief one.

### Tenancy

The access token carries `org`. The auth middleware confirms an active membership and puts
`orgId` on the principal. `tenantOf(req)` is the accessor every route uses. That `orgId` is
passed to `query()`, which sets `app.current_org`, which activates row-level security.

**Three layers, each independently sufficient:** the route scopes by org, the SQL filters by
org, and the database refuses cross-tenant rows. You would have to defeat all three to leak
data.

### RBAC

Five ranked roles: `owner(5) > admin(4) > manager(3) > reviewer(2) > viewer(1)`. Checks use
`atLeast(role, 'manager')` rather than listing roles, so adding a tier later does not require
auditing every call site.

**Separation of duties** is enforced on top: whoever raises an approval cannot decide it, even
if they are an owner.

---

## Part 8 — The API

Full endpoint reference is `docs/api.md`. Here is what you need to *understand*.

### The request pipeline

```
correlation-id → helmet → cors → rate-limit → [route] → auth → RBAC
   → zod validation → idempotency → handler → service → engine/SQL
   → response | error handler
```

Rate limiting keys on user id when authenticated, IP otherwise, so one noisy tenant cannot
exhaust another's budget. `/livez` and `/readyz` are exempt.

### Error handling is centralised

One `setErrorHandler`. `AppError` subclasses map to stable codes; Zod becomes 400 with field
paths; Postgres codes map to sensible HTTP (`23505` → 409, `40001` → 409 "someone changed this
at the same time"). Anything unrecognised is logged in full and returned as an opaque 500.
**Internal detail never reaches a client in production.**

Every response carries `correlationId`. That is the string a customer quotes and you grep.

### Three conventions worth internalising

**Idempotency.** Send `Idempotency-Key` on a mutating POST; the first response is stored and
replayed. A repeat with a *different* body is 409. This is what makes a double-tapped Approve
safe on a flaky connection.

**Optimistic locking.** `lockVersion` in, `expectedVersion` out. Stale → 409.

**422 means the method refused.** Not a validation error — a rule of the product. Retiring a
check with fewer than 5 graded outcomes, or a change that fails the signal gate. Both write a
`declined_changes` row, which is exactly what the Safeguards screen displays. This is the
methodology defending itself in code.

---

## Part 9 — AI

### The posture

AI is **additive and optional**. With `AI_DRIVER=disabled` — the default — the entire product
works. Every recommendation you see today comes from the deterministic engine, not a model.

The rule enforced everywhere: **the model proposes, a person disposes, and when no provider
is configured the layer returns an explicit `unavailable` rather than inventing text.** Silence
is safer than a confident guess about someone's job.

### How the abstraction works

`ai/index.ts` defines a `Provider` interface — `isConfigured()`, `defaultModel`, `complete()` —
and implements it four times (Anthropic, OpenAI, Gemini, Azure OpenAI). `complete()` resolves
the configured provider, retries transport failures with exponential backoff, falls back to a
second provider if configured, validates JSON when `expectJson` is set, and **records every
call** to `ai_requests` — provider, model, tokens, cost, latency, attempts, correlation id,
and whether it fell back.

Costs are computed from a published price table. That table is the thing to keep current.

### Adding a provider

1. Write a `Provider` object. Roughly 30 lines: configured check, default model, one HTTP call.
2. Add it to the `PROVIDERS` map.
3. Add the enum value in `config/index.ts` and the key to `.env.example`.
4. Add its pricing to `PRICING`.

Nothing else changes.

### Prompts

`prompt_versions` stores prompts by `key` + `version`, with a partial unique index ensuring
exactly one active version per key. **Never edit a prompt in place** — insert a new version and
flip `is_active`. Because `ai_requests` records `prompt_key` and `prompt_version`, you can
compare quality across versions and roll back by flipping a flag.

To create a prompt safely: insert inactive → run it against saved inputs → compare outputs and
cost → activate → watch `ai_requests` for a day.

### Where AI would earn its place first

Read synthesis (propose demands from uploaded documents, each as a graded proposal a person
confirms) and drift explanation (given the same `basis` the engine used, write the plain-language
paragraph). Both are *proposal* surfaces where a human confirms — which is the only shape that
respects the methodology.

---

## Part 10 — Where the methodology lives

**The methodology lives in exactly one file: `server/src/modules/engine.ts`.**

That is the most important sentence in this document. Everything else — routes, tables, React
— is delivery. If you understand this file you understand the product.

### What is in it

| Concern | Function | Thresholds |
| --- | --- | --- |
| Is this role healthy? | `assessHealth()` | `WATCH_GAP 0.06`, `DRIFT_GAP 0.12`, `RECENT_WINDOW 6` |
| What is causing it? | `assessHealth()` → `likelyCause` | ordered rules: conditions → reading → person |
| Can we trust this check? | `gradeCheck()` | `MIN_SAMPLE_FOR_JUDGEMENT 5`, `RELIABLE_ACCURACY 70` |
| What should we do? | `recommend()` | derived from the above |
| Is this change allowed? | `signalGate()` | 3 independent sources, `NOISE_FLOOR 0.03` |

**Thresholds are module constants at the top of the file.** Not in the database, not in
config. That is a deliberate choice: a threshold change is a methodology change, and it should
go through code review, a test, and a version — not a runtime toggle someone nudges on a
Friday.

### How the methodology is enforced beyond the engine

- **`signalGate()` in `roles.routes.ts`** — a change that fails is refused with 422 and
  recorded in `declined_changes`.
- **The retire-a-check guard** — refuses below 5 graded outcomes.
- **Separation of duties** — the raiser cannot approve.
- **Append-only history** — `role_versions` snapshots before every accepted change;
  `audit_logs` rejects UPDATE and DELETE at the database.

The product does not just *describe* a discipline. It refuses to violate it, and shows you
what it refused.

### The property that makes it defensible

Every recommendation stores its `basis` — the exact numbers it came from. Six months later,
in a room with a customer, you can show the inputs and re-derive the conclusion. That is only
possible because the engine is pure. Protect that.

---

## Part 11 — Shipping methodology v2

The hard requirement: **historical conclusions must not silently change.** A customer who reads
a March report next year must see what it said in March.

### The versioning model to adopt

The engine is currently implicitly v1. Make it explicit:

```ts
// engine/v1.ts   — frozen, never edited again
// engine/v2.ts   — the new one
// engine/index.ts
export const ENGINE_VERSIONS = { v1, v2 } as const
export function engineFor(version: string) { ... }
```

Then:

```sql
ALTER TABLE organizations ADD COLUMN engine_version text NOT NULL DEFAULT 'v1';
ALTER TABLE recommendations ADD COLUMN engine_version text NOT NULL DEFAULT 'v1';
ALTER TABLE role_versions ADD COLUMN engine_version text;
```

An organisation is pinned to a version. Existing customers stay on v1 until they opt in; new
organisations default to v2. Historical rows carry the version that produced them, so a report
can always be read in its own terms.

### The step-by-step

1. **Copy, do not edit.** `cp engine.ts engine/v1.ts`, freeze it, write `engine/v2.ts`.
2. **Copy the tests too.** `engine.v1.test.ts` must keep passing forever — it is the contract
   that old customers still get old answers.
3. **Write v2 tests first**, describing the new behaviour before implementing it.
4. **Migration** adds `engine_version` columns, defaulting to `'v1'` so nothing moves.
5. **`roles.service.ts`** looks up the organisation's version and calls `engineFor(version)`.
   This is the only orchestration change.
6. **Stamp outputs** — write `engine_version` onto recommendations and role versions.
7. **API:** no endpoint changes. Add `engineVersion` to the role response so support can see
   it.
8. **UI:** usually nothing. If v2 introduces a genuinely new concept, that is a new surface,
   and it should still open with an answer sentence.
9. **Migrate a customer** by updating one column and enqueuing `maintenance.reassess` for
   that org. Health recomputes under v2; history keeps its v1 stamps.
10. **Rollback** is the same column, back to `'v1'`.

### What must never change

`role_versions`, `timeline_events`, `hiring_decisions`, `evidence`, `declined_changes`,
`audit_logs`, and any `basis` already written. Never backfill a new threshold over old
conclusions — that rewrites history and destroys the property that makes the product
defensible.

---

## Part 12 — Adding a feature

### First, the feature you actually need: connect the halves

Do this before anything else. In order:

1. **`src/services/http.ts`** — already written. Read it.
2. **`src/auth/AuthContext.tsx`** — replace the four method bodies with calls to
   `/v1/auth/*`. Keep the signatures; nothing else in the app changes. Delete the local
   hashing.
3. **`src/services/api.ts`** — replace each function body with a `request()` call. Same
   signatures.
4. **Data fetching** — add TanStack Query. Pages currently call `useStore(selector)`; they
   will call `useQuery`. This is the largest mechanical change.
5. **`src/store/`** — keep it, gated behind `apiConfigured`, as an offline demo mode. It is
   genuinely useful for sales. Or delete it; do not leave it ambiguous.
6. **Tests** — the web tests currently test the local store. Point them at a mocked HTTP layer.

Budget a week. Do it with both processes running.

### Then: adding "Role Risk Score" — the general workflow

**Order: engine → database → service → API → UI → tests.** Each layer depends on the one
before, and you want the thing that decides to exist before the thing that displays it.

**1. Engine first (with the test first).**

```ts
// engine.test.ts
it('scores a role with an unreliable check and open obstacles as high risk', () => {
  expect(riskScore({ assessment, checks, openFixConstraints: 2, openings: 4 }).band).toBe('high')
})

// engine.ts
export const RISK_WEIGHTS = { gap: 0.5, unreliableChecks: 0.2, obstacles: 0.2, openings: 0.1 }
export function riskScore(input): { score: number; band: 'low'|'medium'|'high'; basis: {...} }
```

Weights as named constants. `basis` returned. Pure.

**2. Database.** New migration — never edit an applied one:

```sql
ALTER TABLE roles ADD COLUMN risk_score numeric(4,3);
ALTER TABLE roles ADD COLUMN risk_band text CHECK (risk_band IN ('low','medium','high'));
CREATE INDEX roles_risk_idx ON roles (org_id, risk_band) WHERE deleted_at IS NULL;
```

**3. Service.** In `recomputeRole()`, call `riskScore()` and include the columns in the
existing UPDATE. It is already inside a transaction, and every caller already invokes it — so
risk stays fresh with zero new plumbing. *This is the payoff of centralising recompute.*

**4. API.** Add the fields to `getRole()` and `listRoles()`. Add `risk` to the list filter
enum. No new endpoint.

**5. UI.** Types first (`src/types/index.ts`), then a `RiskBadge` in `components/ui/`, then
surface it — and remember the rule: if risk is worth showing on Home, it belongs in the
answer sentence, not as a number floating beside the title.

**6. Tests.** Engine tests for the maths and boundaries; a service test that recompute writes
it; a UI test that the badge renders each band.

**Why this order.** Frontend-first means guessing the shape and rewriting. Database-first means
schema before you know what you need. Engine-first forces you to define the decision precisely,
and everything downstream falls out of it.

---

## Part 13 — Deployment

### Environments

| | Web | API | Database |
| --- | --- | --- | --- |
| Local | `npm run dev` | `npm run dev` | Docker Postgres |
| CI | build + test | build + test against real Postgres | ephemeral service container |
| Staging | Render static site | Render web service | Render Postgres (own instance) |
| Production | Render static site | Render web service | Render Postgres + backups |

**Staging must have its own database.** Sharing one with production is how you delete customer
data on a Tuesday.

### Environment variables

Two required: `DATABASE_URL`, `JWT_SECRET` (32+ chars, `openssl rand -base64 48`). Everything
else has a working default.

**The rule that matters:** Vite inlines `VITE_*` at *build* time. They are readable in the
shipped JavaScript. **A `VITE_` variable can never hold a secret.**

Server secrets live in Render's environment, never in the repository. `config/index.ts`
refuses to start production with a dev secret, insecure cookies, or an `http://` CORS origin.

### Migrations

Forward-only. Applied at boot under an advisory lock, one transaction each, checksummed — a
migration edited after being applied causes a hard failure rather than silent divergence.

**There is no `down`.** That is deliberate: down-migrations are usually written once, never
tested, and lie. To reverse, write a new forward migration.

**Expand/contract for anything risky:** add the new column → deploy code writing both →
backfill → deploy code reading new → drop old in a later release. Never rename or drop in the
same deploy as the code change.

### Rollback

- **Web:** Render keeps previous builds; roll back in the dashboard. Instant, safe.
- **API:** redeploy the previous image. Safe **only if** the schema is still compatible —
  which expand/contract guarantees and a rename does not.
- **Database:** restore from backup. Test this. An untested restore is not a backup.

### CI

`.github/workflows/ci.yml` runs both applications. The API job spins up real Postgres and runs
migrations **twice** — the second run proves idempotency, which is what a rolling deploy
actually does.

---

## Part 14 — Operations

### Daily (5 minutes)

- `/healthz` on the API — database latency, adapter drivers.
- Error rate in logs: `grep '"level":50'`. New error codes matter more than volume.
- Dead letters: `SELECT count(*) FROM dead_letters WHERE created_at > now() - interval '1 day'`.
  **Should be zero.** Anything here is work that silently did not happen.

### Weekly

```sql
-- jobs backing up?
SELECT status, count(*) FROM jobs GROUP BY status;
SELECT max(now() - run_at) FROM jobs WHERE status = 'pending';

-- AI spend by org
SELECT org_id, sum(cost_usd), count(*) FROM ai_requests
 WHERE created_at > now() - interval '7 days' GROUP BY org_id ORDER BY 2 DESC;

-- refresh-token reuse — a spike means credential theft
SELECT count(*) FROM sessions
 WHERE revoked_reason = 'refresh_token_reuse' AND revoked_at > now() - interval '7 days';
```

That last one is a security alert, not a metric. Investigate every occurrence.

### Monthly

- Database size and the largest tables; `audit_logs` and `ai_requests` grow fastest.
- Slowest queries via `pg_stat_statements`.
- Index usage — `pg_stat_user_indexes` with `idx_scan = 0` means dead weight.
- Dependency audit (`npm audit`), and a restore drill into a scratch database.
- Retention: decide how long `audit_logs` and `ai_requests` live. This is a compliance
  decision, not a technical one — make it deliberately.

### What to alert on

Page someone: `/readyz` failing, error rate above baseline, dead letters non-zero, oldest
pending job over an hour, refresh-token reuse.

Do not page: single 500s, AI provider timeouts (they retry and fall back), rate-limit 429s.

### The observability gap

Correlation ids and structured logs exist; there is no exporter. Add OpenTelemetry and an
error tracker before you have customers depending on you. That is the highest-value
operational work outstanding.

---

## Part 15 — Scaling

Roughly honest thresholds:

**10 → 100 users.** Nothing changes. A single API instance and a small Postgres handle this
comfortably. Do not optimise; gather data.

**100 → 1,000.** Two API instances behind Render's load balancer (the app is stateless — the
only shared state is Postgres, and the job queue already claims safely). Raise
`DATABASE_POOL_MAX`. Add `pg_stat_statements` and index what is actually slow.

**1,000 → 10,000.** First real changes:
- **PgBouncer** in transaction mode — connection count becomes the binding constraint.
- **Read replica** for dashboards and reports; keep writes on the primary.
- **Redis cache** for role lists and notification counts, invalidated on recompute.
- **Split the worker** into its own process, so a slow job cannot affect request latency.

**10,000 → 100,000.**
- **Partition** `audit_logs`, `ai_requests` and `timeline_events` by month. They are
  append-only and time-ordered, which is exactly what partitioning wants.
- **Move the queue** to Redis or SQS if job volume outgrows Postgres.
- **Dedicated search** (Postgres full-text first; Elasticsearch only if you must).
- **Cloud storage** — the local driver stops making sense across instances.
- **Cache AI responses** where inputs repeat.

**100,000 → 1M.** Now you shard, most likely by organisation, which is straightforward
*because every tenant-scoped table already carries `org_id`*. That column is the seam that
makes this possible without a rewrite. Consider dedicated infrastructure for large customers —
the `tenancy` column on `organizations` already anticipates it.

**What does not change at any scale:** the engine. It is pure and cheap. It will never be your
bottleneck.

---

## Part 16 — Codebase map

### Central — many things depend on these

```
server/src/db/pool.ts          ← everything that touches data
server/src/modules/engine.ts   ← every judgement
server/src/middleware/auth.ts  ← every protected route
server/src/config/index.ts     ← imported at boot by nearly everything
src/store/db.ts                ← every web page (today)
src/components/layout/AppShell ← every signed-in screen
```

### Business logic (change deliberately, with tests)

`engine.ts` · `roles.service.ts` · `roles.routes.ts` · `workspace.routes.ts` ·
`auth.routes.ts` · `jobs/handlers.ts` · `src/services/api.ts`

### Infrastructure (change rarely, understand fully)

`pool.ts` · `migrate.ts` · `queue.ts` · `middleware/*` · `lib/jwt.ts` · `lib/password.ts` ·
`app.ts` · `server.ts`

### Reusable leaves (safe to change, low blast radius)

Everything in `src/components/ui/` · `src/lib/` · `src/hooks/` · `server/src/lib/ids.ts`

### Almost never change

```
server/src/db/migrations/*.sql   applied migrations are immutable — add a new one
server/src/lib/jwt.ts            token format; changing it invalidates every session
server/src/lib/password.ts       hash parameters; changing them invalidates every password
server/src/db/pool.ts            the tenant-scoping contract
```

---

## Part 17 — The 50 files that matter most

Ranked by how much understanding them buys you. The first 15 are the product; after ~35 the
returns flatten sharply.

| # | File | Why |
| --- | --- | --- |
| 1 | `server/src/modules/engine.ts` | The methodology. The product. |
| 2 | `server/src/db/migrations/002_domain.sql` | The domain model in its truest form |
| 3 | `server/src/modules/roles.service.ts` | Orchestration; `recomputeRole` is the hub |
| 4 | `server/src/db/pool.ts` | Tenant isolation contract |
| 5 | `server/src/middleware/auth.ts` | Who you are, what you may do |
| 6 | `server/src/modules/auth.routes.ts` | Every authentication edge case |
| 7 | `server/src/modules/roles.routes.ts` | Where rules refuse (signal gate, retire guard) |
| 8 | `server/src/db/migrations/001_init.sql` | Identity and access model |
| 9 | `server/src/db/migrations/004_rls.sql` | Isolation enforced by the database |
| 10 | `server/src/config/index.ts` | Everything configurable; refuses unsafe production |
| 11 | `src/store/db.ts` | Web data layer today; the thing the API replaces |
| 12 | `server/src/jobs/queue.ts` | How background work is claimed and retried |
| 13 | `server/src/ai/index.ts` | Provider abstraction, cost, fallback |
| 14 | `server/src/app.ts` | Middleware order — subtle and important |
| 15 | `server/src/server.ts` | Boot order and graceful shutdown |
| 16 | `src/services/http.ts` | The API client (unwired — read before rewiring) |
| 17 | `src/auth/AuthContext.tsx` | Web auth; first file to rewrite |
| 18 | `server/src/db/seed.ts` | The demo; also proof the engine works |
| 19 | `src/store/seed.ts` | The demo story in the web app |
| 20 | `server/src/middleware/errorHandler.ts` | Every failure the client sees |
| 21 | `src/store/useStore.ts` | Subscription; has a hard-won correctness comment |
| 22 | `server/src/modules/workspace.routes.ts` | Triggers, approvals, notifications, search |
| 23 | `src/pages/RolePage.tsx` | The richest screen |
| 24 | `src/types/index.ts` | Web domain model |
| 25 | `server/src/db/migrate.ts` | Migration semantics and safety |
| 26 | `server/src/jobs/handlers.ts` | What happens without a person present |
| 27 | `server/src/lib/password.ts` | Argon2 + timing equalisation |
| 28 | `server/src/lib/jwt.ts` | Token format |
| 29 | `src/components/layout/AppShell.tsx` | The signed-in shell |
| 30 | `server/src/middleware/idempotency.ts` | Why a double-tap is safe |
| 31 | `src/services/api.ts` | Web mutations; rewrite target |
| 32 | `server/src/lib/audit.ts` | Append-only trail |
| 33 | `src/pages/HomePage.tsx` | Answer-first, done properly |
| 34 | `server/src/jobs/scheduler.ts` | Periodic work, idempotent |
| 35 | `src/components/layout/PageHeader.tsx` | Enforces the UX rule |
| 36 | `server/src/modules/health.routes.ts` | Liveness vs readiness |
| 37 | `src/components/UpdateSheet.tsx` | The guided change flow |
| 38 | `server/src/db/migrations/003_platform.sql` | Audit, jobs, AI tables |
| 39 | `src/index.css` | Design tokens — all colour lives here |
| 40 | `src/pages/HiringPage.tsx` | Where predictions get graded |
| 41 | `server/src/email/index.ts` | Email adapter |
| 42 | `server/src/storage/index.ts` | Storage adapter, upload validation |
| 43 | `src/App.tsx` | Routes and code splitting |
| 44 | `src/main.tsx` | Provider order |
| 45 | `server/test/engine.test.ts` | The methodology's contract |
| 46 | `src/components/CommandPalette.tsx` | Navigation at scale |
| 47 | `tailwind.config.js` | Tokens → utilities |
| 48 | `docker-compose.yml` | The whole stack locally |
| 49 | `.github/workflows/ci.yml` | What must pass |
| 50 | `server/scripts/check-rls.mjs` | Guards isolation against future migrations |

---

## Part 18 — Things you must never do

### Data corruption

- **Never edit an applied migration.** The checksum guard will refuse to start. Write a new one.
- **Never `UPDATE` or `DELETE` a historical table** — `role_versions`, `timeline_events`,
  `hiring_decisions`, `evidence`, `declined_changes`, `audit_logs`. The last one is enforced by
  a trigger; the rest rely on you.
- **Never set `health` directly.** It is computed. Writing it produces a role whose state
  contradicts its own evidence.
- **Never backfill a new threshold over old conclusions.** That rewrites history.

### Authentication

- **Never put the access token in `localStorage`.** It is in memory deliberately.
- **Never change `lib/jwt.ts`'s format or `JWT_SECRET`** without accepting that every session
  dies instantly.
- **Never change Argon2 parameters in place** — existing hashes stop verifying. Migrate on
  next successful login instead.
- **Never remove the dummy-hash timing path** in `verifyPassword`. It is what stops account
  enumeration.
- **Never trust a role claim from the client.** The middleware re-reads the membership for a
  reason.

### Isolation

- **Never query with a raw `pg` client.** Go through `pool.ts` or you lose tenant scoping.
- **Never add a table with `org_id` without an RLS policy.** `check:rls` will fail the build —
  let it.
- **Never interpolate values into SQL.** Everything is parameterised today; keep it that way.

### The engine

- **Never add I/O to `engine.ts`.** Not a query, not a fetch, not a clock read in a decision
  path. Purity is what makes conclusions reproducible.
- **Never move thresholds into the database.** A threshold change is a methodology change and
  belongs in code review.
- **Never let AI write directly to domain tables.** It proposes; a person confirms.

### Deployment

- **Never put a secret in a `VITE_` variable.** It ships in the JavaScript.
- **Never rename or drop a column in the same deploy as the code change.** Expand/contract.
- **Never deploy without running migrations first** — the boot sequence handles this; do not
  work around it.

### Frontend

- **Never derive inside `useStore`'s `getSnapshot`.** There is a regression test explaining
  why. It caused an infinite render loop that took out most screens.
- **Never import from `pages/` or `store/` inside `components/ui/`.**
- **Never hardcode a colour.** Use the tokens, or dark mode breaks.

---

## Part 19 — If I were leaving tomorrow

### The honest state

You have a genuinely good engine, a solid database design, and a well-built API — and **they
are not yet connected to the interface.** That gap is the single most important thing on your
plate, and everything else can wait behind it.

Nothing here has ever run against a live database. The code was written carefully and
validated statically — imports resolve, SQL references real tables, RLS coverage is enforced —
but the first `docker compose up` will find things. Expect a handful of small errors, not
structural ones.

### Technical debt, honestly

1. **The frontend/backend gap.** Above. A week.
2. **No integration tests.** Engine and security logic are tested; no test proves a request
   goes in and the right rows come out. Add supertest against a real Postgres.
3. **No observability exporter.** Correlation ids and structured logs exist; nothing collects
   them.
4. **`src/store/seed.ts` is 795 lines** duplicating `server/src/db/seed.ts`. When the API is
   wired, one of them should go.
5. **SMTP/SES/S3/Azure/GCS drivers throw** rather than being implemented — a deliberate
   choice (fail loudly, don't drop a customer's document), but it is still work outstanding.
6. **No SSO, no billing.** Both are real enterprise requirements and neither is started.
7. **`auth.routes.ts` is 544 lines.** It is coherent, but it would read better split into
   session, password, and registration concerns.

### What to fix first, in order

1. Connect the halves.
2. Run it, and fix what the first real run reveals.
3. Integration tests around auth and the two refusal rules — those are what you cannot afford
   to break.
4. Error tracking and OpenTelemetry.
5. Then features.

### Never rewrite

**`engine.ts`.** Extend it, version it, test it — but the purity and the `basis` receipts are
what make this product defensible rather than merely opinionated.

**The RLS model.** Three independent layers of isolation is the right posture for software
holding employee performance data.

**The append-only history.** Everything the product claims about honesty rests on it.

### Decisions that should hold

Pure engine · no ORM · Postgres as the queue · thresholds in code · answer-first UI ·
credentials as the only external requirement · adapters that fail loudly rather than silently.

### Decisions that may evolve

Monolith → services (only when a module's scale genuinely demands it) · Postgres queue →
Redis · the browser-local store (delete once the API is wired) · REST → could gain GraphQL if
clients get complex · Render → any container platform.

### The last thing

The temptation with this codebase will be to add features, because the foundation makes it
easy. Resist for one month. Connect the halves, run it, watch it, get integration tests around
the parts that refuse things. A product whose refusals are untested is a product whose central
claim is untested.

Then build whatever you like on top. It will hold.
