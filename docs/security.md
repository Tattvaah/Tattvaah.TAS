# Security posture — read before any external use

## Summary

**This build is a demonstration client. It is not secure, and it must not hold real personal
data.** Everything below is a deliberate, documented consequence of having no backend yet —
not an oversight — but the consequences are real.

## What is true today

| Property | Status |
| --- | --- |
| Authentication | Browser-only. Trivially bypassed. |
| Authorisation | None enforced. Roles exist as labels, not permissions. |
| Data at rest | Plain JSON in `localStorage`, readable by anyone with the device. |
| Data in transit | N/A — nothing leaves the browser. |
| Multi-tenancy | None. One workspace per browser profile. |
| Audit trail | Present in the UI, but locally editable. Not evidentiary. |
| Rate limiting | None possible client-side. |
| Secrets | None in the repository. Verify before every commit. |

## Specific weaknesses

1. **Sign-in can be bypassed.** The session lives in `localStorage`. Writing a valid-looking
   object grants access. Nothing server-side validates it.
2. **Password hashes are local.** SHA-256 with a per-account salt, computed and compared in
   the browser. Fine as a demonstration of the flow; it is not credential security, and it
   has no work factor (a real system needs bcrypt/argon2 server-side).
3. **Password reset issues its own token.** With no email provider, the reset code is handed
   straight to whoever asked. Anyone who knows an email address can reset that account.
4. **XSS would expose everything.** Sessions and data sit in `localStorage`, reachable by any
   injected script. React escapes rendered content by default and the app uses no
   `dangerouslySetInnerHTML`, but the blast radius is total if that ever changes.
5. **Demonstration credentials are public.** They are in the README and on the sign-in
   screen, by design.

## What has been hardened

- Security headers are set for both deployment paths — CSP, `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` (see
  `nginx/default.conf.template` and `render.yaml`).
- No `dangerouslySetInnerHTML` anywhere; no `eval`; no `innerHTML` assignment.
- No runtime environment variables, so no secret can be leaked through the bundle. Note that
  any `VITE_*` variable added later **is embedded in the shipped JavaScript** and must never
  hold a secret.
- Sessions carry a 12-hour expiry, enforced on a timer as well as at boot.
- All storage access is wrapped — private browsing and blocked storage degrade to in-memory
  operation instead of crashing.

## Before production

Non-negotiable, in order:

1. Server-side identity (bcrypt/argon2, HTTP-only `SameSite` cookies, CSRF tokens, rate
   limiting, real password-reset email).
2. Server-side authorisation on every endpoint. Never trust the client's role.
3. A database with tenant isolation enforced at the query layer.
4. An append-only audit log the client cannot write to.
5. Dependency scanning and a security review before customer data touches the system.
