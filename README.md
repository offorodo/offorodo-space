# Offorodo Space (frontend)

Next.js + TypeScript frontend for the private Offorodo Space. Talks only to `offorodo-space-api`; never to D1 or Telegram.

## Setup
Requires Node 22.19 or newer. Install with `npm ci`.
```bash
npm ci
cp .env.example .env.local
npm run dev
```
Variables (placeholders only, see `.env.example`):
- `NEXT_PUBLIC_API_BASE_URL`: API base URL. Public by design; never put secrets in `NEXT_PUBLIC_*`.
- `NEXT_PUBLIC_DEV_PREVIEW=1`: development only. Shows the signed-in UI with sample data. Ignored in production builds. It is not authentication.

Scripts: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Status
**Implemented:** app shell and navigation, sign-in form, session gate and sign-out wiring, dashboard layout, typed API client (credentials, timeout, cancellation, error mapping) with tests, loading/empty/error states.
**Mocked (adapter in `src/lib/api/mock.ts`):** session and all dashboard data. Dashboard shows a "Sample data" notice. Sign-in always reports that the API has no auth yet.
**Real:** only `GET /api/v1/status` through the client.
**Unfinished:** dialog and toast components, component tests, notes/files/bookmarks/resources/tasks/activity/settings modules (placeholders), real auth.

Required backend endpoints: [docs/api-contract.md](docs/api-contract.md).
