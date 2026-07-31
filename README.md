# TAS · One Role

Keep every important role aligned to the work it actually does.

Every screen opens with one plain sentence — *"One role needs you."* — and the supporting
evidence follows. Customers never see internal terminology; they see roles, health, hiring
confidence and what to do next.

React + TypeScript + Vite + Tailwind. Runs and deploys with **no credentials required**.

---

## Quick start

```bash
npm install
npm run dev         # http://localhost:5173
npm test            # unit + regression suite
npm run typecheck   # strict TypeScript
npm run build       # production bundle
```

**Sign in to the demonstration workspace:**

| | |
| --- | --- |
| Email | `demo@happiestminds.com` |
| Password | `Demonstration2026` |

The sign-in screen has a **Fill demo credentials** button. You can also create your own
account — sign-up, sign-out, session restore and password reset all work.

> First `npm install` creates `package-lock.json` — commit it so CI and Docker can use `npm ci`.

---

## What actually works

Everything below is wired to real state that persists across reloads.

**Accounts** — sign in, sign up, sign out, password reset, session restore (12-hour expiry),
protected routes. Passwords are salted and SHA-256 hashed; sessions are tokenised.

**Roles** — search, filter, prioritised list (whatever needs attention is first, healthy
roles recede). Add a role with a validating form.

**One flagship role** — Senior GenAI Engineer, with eighteen months of history: what the
business needs, what's in the way, hiring checks and their accuracy, a timeline of business
events, supporting evidence, reviews, documents, insights, recommendations and approvals.

**Real actions** — accept or dismiss a recommendation, approve or reject with a note, retire
an unreliable hiring check, defer or work through a change, mark notifications read, restore
the demo workspace. Each writes to the store, updates the role's history, and raises a
notification.

**The guided change** — a five-step flow that records a real change with a follow-up date.

**"What is TAS One Role?"** (`/learn`) — a five-minute interactive introduction: the story,
before/after, questions, what it is *not*, analogies, and the worked example.

**Everywhere** — light/dark themes, loading and empty and error states, keyboard access,
WCAG AA contrast, reduced-motion support, mobile-first layouts (bottom tabs → sidebar at
`lg`).

---

## Architecture

```
src/
  auth/        AuthContext (hashing, sessions), ProtectedRoute
  store/       db.ts (persistence + subscriptions), seed.ts (demo workspace), useStore
  services/    api.ts — every read and mutation
  components/  ui/ (design system) · layout/ (shell) · UpdateSheet · RowList
  pages/       one file per route, each opening with PageHeader
  theme/       light/dark via CSS-variable swap
```

**The data layer is a real repository with a swappable driver.** Today it persists to browser
storage, so the whole app functions with zero credentials. To move to a server, replace the
`read`/`write` bodies in `src/store/db.ts` and the function bodies in `src/services/api.ts`
with HTTP calls — no component changes. The same is true of `src/auth/AuthContext.tsx`: its
four methods are exactly the surface a real identity provider plugs into.

See `docs/architecture.md`, `docs/design-system.md`, `docs/demo-script.md`,
`docs/deployment.md`, `docs/roadmap.md`.

---

## Deploy to Render

**Static Site (recommended).** Build `npm install && npm run build`, Publish `dist`, and add a
rewrite `/*` → `/index.html`. The included `render.yaml` does this as a Blueprint.

**Docker.** The multi-stage `Dockerfile` builds and serves `dist/` with nginx on `$PORT`.

Full steps in `docs/deployment.md`.

---

## Keyboard

| Shortcut | Action |
| --- | --- |
| `⌘K` / `Ctrl-K` | Open the command palette — jump to any role, page or action |
| `↑` `↓` | Move through results |
| `Enter` | Open the highlighted result |
| `Esc` | Close any palette, dialog or sheet |
| `Tab` | Move through the page; focus is trapped inside dialogs and restored on close |

A skip-to-content link is the first focusable element on every signed-in page.

---

## Tests

`npm test` runs a Vitest suite covering the store, the service layer, date helpers and the
subscription hook — including regression tests for defects found during the release audit
(snapshot stability, demo-restore account preservation, deterministic history ordering).

Not yet covered: end-to-end journeys (Playwright), visual regression, load testing.

---

## Honest scope

This is a complete, functional **front-end application with a browser-local persistence and
sign-in layer**. Read `docs/security.md` before showing it to anyone outside your own team.

**It is not secure software and must not hold real personal data.** Authentication runs
entirely in the browser: anyone can bypass it with developer tools, all data is readable on
the device, and the password-reset flow issues its own token. That is acceptable for a demo
or a design partner walkthrough; it is not acceptable for production use with real employee
records.

There is no backend, no database, no multi-tenancy, no server-side authorisation, no billing
and no integrations. Those are named and sequenced in `docs/roadmap.md`, and the exact files
each one attaches to are listed in `docs/architecture.md`.

Practically: deploy this today for demos and design-partner conversations. Building the
server is the next project — and it is a prerequisite for selling.

## License

MIT © Tattvaah
