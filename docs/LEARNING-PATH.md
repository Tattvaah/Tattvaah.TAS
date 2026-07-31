# How to Become an Expert in TAS One Role

A five-stage plan, roughly four weeks at a few focused hours a day. Each stage ends with
something you can *do*, not something you have read.

The order is deliberate: **run it, then understand what decides, then understand what
protects, then understand what displays, then change it.** Most people reverse this and start
with the UI, because it is visible. That is the slow route — the interface makes no sense
until you know what the engine is saying.

---

## Stage 0 — Get it running (half a day)

Do not read anything first. Run it.

```bash
docker compose up --build
# web  http://localhost:5173
# api  http://localhost:8080/healthz
```

Sign in as `demo@happiestminds.com` / `Demonstration2026`.

Then follow `docs/demo-script.md` end to end — twelve minutes. Retire the slipping hiring
check. Walk the guided change. Decide the pending approval.

**Then break something on purpose:**

```bash
curl -s localhost:8080/v1/roles                     # 401 — no token
curl -s localhost:8080/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"demo@happiestminds.com","password":"wrong"}'   # 401, same message as unknown user
```

Do that eight times and watch the account lock. That is `auth.routes.ts` defending itself, and
you will understand it far better having triggered it than having read it.

**You can move on when** you can describe, in your own words, what the product told you about
the Senior GenAI Engineer role and why.

---

## Stage 1 — The engine (2–3 days)

This is the highest-leverage reading in the entire codebase. One file.

**Read, in this order:**

1. `server/src/modules/engine.ts` — all 266 lines. Slowly.
2. `server/test/engine.test.ts` — the tests are the specification.

**Understand specifically:**

- Why `assessHealth` looks at a *window* and a *slope*, not the latest value.
- Why `gradeCheck` returns `reliable: null` below five outcomes. (What would go wrong if it
  guessed?)
- Why `signalGate` returns *every* failure rather than the first.
- Why `recommend()` puts the numbers into `rationale` as well as `basis`.

**Do this:**

```bash
cd server && npx vitest run test/engine.test.ts
```

Then change `DRIFT_GAP` from `0.12` to `0.30` and run again. Watch which tests fail and think
about which customers those failures represent.

**Put it back.**

Then write one new test yourself: a role with a widening gap but no obstacles and no recent
demand change. Assert the cause. That single exercise teaches you the cause-attribution logic
better than any explanation.

**You are done when** you can predict `assessHealth`'s output for a set of signals without
running it.

---

## Stage 2 — The data model and what protects it (3–4 days)

**Read in this order:**

1. `server/src/db/migrations/001_init.sql` — identity
2. `server/src/db/migrations/002_domain.sql` — the domain
3. `server/src/db/migrations/004_rls.sql` — isolation
4. `server/src/db/pool.ts` — how isolation is switched on
5. `server/src/middleware/auth.ts` — who you are
6. `server/src/lib/password.ts` and `lib/jwt.ts` — the two token halves

**Prove tenant isolation to yourself.** This is the exercise that makes multi-tenancy real:

```sql
-- psql into the container
SELECT set_config('app.current_org', '00000000-0000-0000-0000-000000000000', false);
SELECT count(*) FROM roles;    -- 0. The rows exist. You cannot see them.

SELECT set_config('app.current_org', '', false);
SELECT count(*) FROM roles;    -- all of them
```

**Then trace one login by hand.** Open `auth.routes.ts` at `POST /login` and follow it:
lookup → timing burn → lock check → verify → session row → refresh token → cookie → access
token. Draw it on paper. Then find where the *next* request re-checks that session in
`middleware/auth.ts`, and articulate why a stateless token alone would not be good enough.

**Understand rotation.** Read the `/refresh` handler and answer: what happens if someone
copies the refresh cookie and both they and the real user use it? Trace the exact lines.

**You are done when** you can explain, without notes, the three independent layers that stop
one customer seeing another's data.

---

## Stage 3 — The request path (3–4 days)

**Read in this order:**

1. `server/src/app.ts` — plugin order. Ask why each is where it is.
2. `server/src/middleware/errorHandler.ts` — every failure a client sees
3. `server/src/modules/roles.routes.ts` — especially the two refusal paths
4. `server/src/modules/roles.service.ts` — especially `recomputeRole`
5. `server/src/middleware/idempotency.ts`
6. `server/src/jobs/queue.ts` and `jobs/handlers.ts`

**The single most important function to understand is `recomputeRole()`.** Find every call
site. Notice that they are all inside transactions. Understand why: if the change committed
and the recompute did not, a role would display a health that contradicts its own data.

**Exercise — make the product refuse you:**

```bash
# Retire a check with too few outcomes → 422 with a rule code
curl -X POST localhost:8080/v1/roles/<id>/checks/<checkId>/retire \
  -H "authorization: Bearer <token>"
```

Then look in `declined_changes` and see your attempt recorded. Then open the Safeguards screen
in the browser and see it displayed. **That round trip — refuse, record, show — is the
methodology enforcing itself, and it is the thing most worth understanding in the whole
system.**

**Exercise — idempotency:** send the same approval decision twice with the same
`Idempotency-Key` and watch the second come back with `idempotent-replay: true`. Then change
the body and watch it 409.

**You are done when** you can add a new endpoint without looking at an existing one for the
shape.

---

## Stage 4 — The interface (2–3 days)

Now the UI will make sense, because you know what it is expressing.

**Read in this order:**

1. `src/main.tsx` and `src/App.tsx` — providers and routes
2. `src/components/layout/PageHeader.tsx` — small, but it is the product's UX rule in code
3. `src/pages/HomePage.tsx` — answer-first done properly
4. `src/store/useStore.ts` — read the comment about `getSnapshot` carefully
5. `src/pages/RolePage.tsx` — the richest screen
6. `src/index.css` — every colour in the product

**Understand the surface rule:** the interface never says "drifting" as a status field. It
says *"One role needs you."* Find where in `HomePage.tsx` a computed health becomes a
sentence. That translation is the product's whole design philosophy.

**Understand the one hard-won bug:** `useStore` subscribes to the root object and derives in
`useMemo`. Read `src/__tests__/useStore.test.tsx`. Deriving inside `getSnapshot` returned a
new array every call, React saw "changed" on every render, and most screens infinite-looped.
Do not simplify it back.

**Exercise:** change one design token in `src/index.css` and watch it propagate through both
themes. Then find any component that hardcodes a colour. (There should be none — if you find
one, that is a bug worth fixing.)

**You are done when** you can add a page that looks like it belongs.

---

## Stage 5 — Change something real (1 week)

Reading stops paying here. Build.

**The project to do first is the one the product actually needs: connect the frontend to the
API.** Part 12 of the handover has the order. It is a week of careful, mostly mechanical work,
and it will teach you both halves better than any further reading.

Do it in this sequence, running both processes, committing at each step:

1. Read `src/services/http.ts` fully.
2. Rewrite `AuthContext`'s four methods against `/v1/auth/*`. Sign in for real.
3. Rewrite `services/api.ts` bodies as `request()` calls.
4. Introduce TanStack Query; convert pages from `useStore` to `useQuery`.
5. Decide the fate of `src/store/` — gated demo mode, or delete. Not ambiguous.
6. Point the web tests at a mocked HTTP layer.

**Then, as a second exercise, add Role Risk Score** exactly as Part 12 describes:
engine → migration → service → API → UI → tests. It touches every layer in the right order and
proves you can extend the system.

---

## What to skip at first

Do not spend early time on: `src/components/ui/*` (read one, you have read them all),
`ExplainerPage.tsx` (excellent copy, no architecture), `src/store/seed.ts` and
`server/src/db/seed.ts` (long, useful later for the demo story), the adapter internals in
`ai/`, `email/`, `storage/` (understand the *interface*; skip the provider bodies until you
enable one), `nginx/`, `tailwind.config.js`, `render.yaml`.

Come back to the seed files when you next present to a customer — the story in them is the
sales narrative, and it is worth knowing well by then.

---

## The four things an expert knows that a reader does not

1. **The engine's purity is load-bearing.** Not a stylistic preference — it is what lets you
   re-derive a March conclusion in September and defend it in a room with a customer.

2. **`recomputeRole()` is the hub.** Every path that could change a role's picture goes
   through it, inside a transaction. This is why derived state is never stale, and it is why
   adding Role Risk Score in Part 12 required almost no new plumbing.

3. **422 is not an error, it is a feature.** The product refusing a change and recording why
   is the methodology defending itself. When you touch that code, you are touching the thing
   customers are actually buying.

4. **`org_id` on every tenant table is the scaling seam.** It is why row-level security works
   today and why sharding by organisation is possible later without a rewrite.

---

## A four-week schedule

| Week | Focus | End state |
| --- | --- | --- |
| 1 | Stages 0–1 | You can predict the engine's output and have modified a threshold |
| 2 | Stage 2 | You have proven isolation in psql and traced a login by hand |
| 3 | Stages 3–4 | You have made the API refuse you and can add a page |
| 4 | Stage 5 | The halves are connected and you have shipped a feature |

At the end you will not need this document, or me.
