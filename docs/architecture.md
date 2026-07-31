# Architecture

## Principles

1. **Answer-first.** Every page opens with `PageHeader`: an eyebrow, one plain sentence, then
   support. Data renders *after* the conclusion, never before.
2. **Customer language only.** Internal methodology terms never appear in the interface. The
   product says "drifting", "hiring confidence", "what the business needs".
3. **Separation by whitespace.** Hairlines and spacing carry structure. Only the thing that
   needs attention becomes an elevated card.
4. **Tokens, not hex.** Colour lives in CSS variables (`src/index.css`), mapped into Tailwind.
   Theming is a variable swap.

## Layers

```
pages/ ──▶ components/ (ui, layout)
  │
  ├──▶ services/api.ts ──▶ store/db.ts ──▶ [driver: browser storage | HTTP]
  │                              ▲
  │                        store/seed.ts
  └──▶ auth/AuthContext ──▶ [driver: local hashing | identity provider]
```

**store/db.ts** holds one immutable `Database` object, persists it, and notifies subscribers.
`useStore(selector)` subscribes via `useSyncExternalStore`, so any mutation re-renders exactly
the screens that read the affected slice.

**services/api.ts** is the only place that mutates. Each function performs a complete
operation — retiring a hiring check also writes a history entry and raises a notification.

**auth/AuthContext.tsx** hashes passwords (SHA-256 + per-account salt), issues and persists a
tokenised session with a 12-hour expiry, and restores it on boot. `ProtectedRoute` gates the
application shell.

## Swapping in a server

Three files, in this order:

1. `store/db.ts` — replace `read`/`write` with fetches.
2. `services/api.ts` — replace bodies with API calls; signatures stay.
3. `auth/AuthContext.tsx` — replace the four methods with your provider's calls.

No page or component changes.

## Responsive model

| Breakpoint | Navigation | Layout |
| --- | --- | --- |
| `< 1024px` | Bottom tabs + quiet FAB | Single column, top bar with updates bell |
| `≥ 1024px` | Left sidebar with account | Content column (max 920px) |

Motion: one fade on route change, one translate for the sheet. `prefers-reduced-motion`
disables both.

## Error handling

`ErrorBoundary` wraps the app with a calm, answer-first fallback. Storage failures degrade to
in-memory operation rather than crashing — private browsing still works.
