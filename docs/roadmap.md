# Roadmap

## Shipped
Authentication and sessions · persistent store · prioritised roles with search and filter ·
the flagship role with full history, evidence, approvals, recommendations, documents and
insights · hiring accuracy with retire-a-check · the guided change flow · notifications ·
settings with workspace restore · the `/learn` introduction · light/dark · mobile-first shell.

## Release blockers (see `docs/security.md`)
Server-side identity · server-side authorisation · database with tenant isolation ·
tamper-proof audit log. Until these exist the product can be demonstrated but not sold.

## Next — server foundation
1. **Postgres + API.** Stand up the backend; swap the three driver files named in
   `docs/architecture.md`. Multi-tenant isolation from day one.
2. **Real identity.** Move `AuthContext` onto your provider; add SSO (Google/Microsoft).
3. **Live data in.** HRIS for exits and headcount, ATS for candidates, delivery tooling for
   outcome measures. These are what make health detection real rather than illustrative.

## Then
Notifications out (email, Slack, digests) · reporting and exports · billing · org/seat
management and permissions · audit views.

## Later
AI assistance (proposes, a person confirms) · SSO/SCIM, SOC 2, ISO 27001 · benchmarks across
role families.

## Engineering hardening
Commit a lockfile · Vitest for `lib`, `store` and `services` · Playwright smoke tests for
sign-in → role → retire check → record change · enable `npm run typecheck` in CI · error
reporting in `ErrorBoundary`.
