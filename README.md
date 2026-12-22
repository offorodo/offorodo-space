# Offorodo Space (frontend)

Next.js + TypeScript frontend for Offorodo Space. The browser talks to the same-origin `/api` path; Next.js rewrites proxy requests to `offorodo-space-api`. The frontend never connects directly to D1 or Telegram.

## Setup

Requires Node 22.19 or newer.

```bash
npm ci
cp .env.example .env.local
# Set API_ORIGIN to your local or deployed Cloudflare Worker origin.
npm run dev
```

`API_ORIGIN` is server-side only and must be set when building/deploying on Vercel. Do not expose it as a `NEXT_PUBLIC_*` variable. The API Worker must allow the exact frontend origin through `ALLOWED_ORIGINS`.

Scripts: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Implemented on this branch

- Public landing page at `/` and owner dashboard at `/dashboard`.
- Real login/session/logout adapter using the same-origin proxy and HttpOnly session cookie.
- Dashboard note counts based on the real vault/note API.
- Basic private vault creation and Markdown note creation/listing.
- CSRF headers for browser mutations.

## Not implemented yet

Public homepage/content publishing, password-protected visitor pages, project and gallery management, file uploads/storage, note editing/deletion, full settings, worker jobs and backups. The mock adapter has been removed.

## Deployment order

1. Merge and deploy the matching API PR first.
2. Apply D1 migrations in order and configure `PASSWORD_PEPPER` and `ALLOWED_ORIGINS` on the Worker.
3. Create the owner using the API repository's local bootstrap script and explicitly apply its SQL.
4. Set `API_ORIGIN` in Vercel to the deployed Worker origin, then deploy this frontend branch.

## Notes

Notes support vaults, search, Markdown preview, and `.md` import/export (done in the browser). Editing, deleting, publishing, public pages, projects, gallery, files and backups need API endpoints that do not exist yet. Deployment configuration is unchanged.
