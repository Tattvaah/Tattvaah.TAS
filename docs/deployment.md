# Deployment

## Environment variables

**The application reads no environment variables today.** It runs and deploys with
none set — data and accounts live in the browser.

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | No | Reserved for the future backend. Not read by any code today. |

Vite inlines `VITE_*` variables at build time, so anything added later must be set in
Render **before** the build runs, and must never hold a secret — build-time variables are
embedded in the shipped JavaScript and are readable by anyone.

## Option A — Render Static Site (recommended)

A Vite SPA compiles to static files.

**Blueprint:** commit `render.yaml`, then Render → **New → Blueprint** and point at the repo.

**Dashboard (always works):**
1. New → **Static Site**, connect the repo.
2. Build Command: `npm install && npm run build`
3. Publish Directory: `dist`
4. Add a **Rewrite**: Source `/*` → Destination `/index.html` (SPA client routing).
5. (Optional) add `VITE_API_BASE_URL` under Environment.

> If your account doesn't accept `runtime: static` in `render.yaml`, use the dashboard steps
> above — they are equivalent.

## Option B — Docker Web Service

The multi-stage `Dockerfile` builds the app and serves `dist/` with nginx.

- Render → **New → Web Service** → Docker.
- No start command needed; the image serves on `$PORT` (nginx template substitutes it).
- The `nginx/default.conf.template` includes the SPA fallback and asset caching.

## CI

`.github/workflows/ci.yml` runs `npm install → lint → build` on push/PR. Add
`npm run typecheck` once you've run it locally and resolved any environment-specific types.

## Notes

- Commit `package-lock.json` after the first install to switch CI/Docker to `npm ci`.
- Static hosting has no server; all "API" calls go to `VITE_API_BASE_URL` (CORS must allow
  the site origin).
