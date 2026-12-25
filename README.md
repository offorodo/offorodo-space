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

- Public site and owner dashboard. Public Projects and Search list only projects the API marks public.
- Overview with health, counts, recent edits and activity; command palette (⌘K / Ctrl+K) with search; quick capture (C).
- Projects: duplicate, reorder, public/private, live preview, delete with undo.
- Trash and restore; password change, active sessions and activity log; light and dark themes.
- Admin page: homepage editor, status, a list of everything public or unlisted, link check, backup download and restore.
  The API returns at most 50 notes per vault, 200 projects, 300 bookmarks and 200 collections, so larger libraries back up only partly.
- Homepage text sections (add, edit, hide, reorder, remove) with draft and publish.
- Publish a note to the homepage, or remove it, from its card. Edits update the published copy (first 2000 characters, plain text) and deleting the note removes it. Bookmark and project cards have the same one-tap homepage button.
- Notes can be pinned to the top, and an unfinished new note is kept as a draft (both stored in this browser; signing out clears the draft). Closing an edit with unsaved changes asks first.
- The homepage opens on a layered painting (`public/art`, day and night; replace a file to change a layer, or regenerate with `scripts/paint-art.py`), sets each section as a chapter, and marks reading progress with a ribbon.
- The Writing page lists the published posts and notes.
- Paper cut theme (Themes, then Select): a cut-paper landscape drawn in code, light and dark, and its palette carries to the other public pages. Needs the API that accepts the `paper` layout.
- Admin, Publish: make notes, links, projects, collections and files (pictures, audio, video, documents) public or private from one list. The Shared page (`/shared`) shows everything public.
- More homepage sections (Now, Lately, Quote, Timeline, Interests, At a glance, Say hello), edited in Admin, Homepage, More sections. Text sections need the API with `extras`.

Needs the matching `offorodo-space-api` branch (including migration 0008).

## Not implemented yet

File and thumbnail uploads, API key management, widget customisation,
favourites, synced pins, drag-and-drop, note autosave.

## Deployment order

1. Merge and deploy the matching API PR first.
2. Apply D1 migrations in order and configure `PASSWORD_PEPPER` and `ALLOWED_ORIGINS` on the Worker.
3. Create the owner using the API repository's local bootstrap script and explicitly apply its SQL.
4. Set `API_ORIGIN` in Vercel to the deployed Worker origin, then deploy this frontend branch.


## Infrastructure Control Center

`/infrastructure` lists projects and services from several Render, Railway, Vercel and Cloudflare accounts (Overview), and monitors consumption (Monitoring): CPU, RAM and bandwidth first, provider comparison, history, monthly limits and forecasts, and account and project breakdowns. Daily history and monthly limits are stored in the browser. Needs the matching API with migrations 0010 and 0011.

The Overview lists services, databases, storage, Workers, Pages and zones, with search, filters, sorting, grouping, 50 rows per page, expandable details, refresh, full rescan and a five-minute sync. Render resources also show CPU and RAM. Keys are entered with "Connect account" and are stored encrypted by the API; the browser never reads them back.

### Operations

Expanding a resource opens **Service controls**, with lifecycle actions (Start, Resume, Suspend, Stop or provider-specific Pause) separated from deploy and maintenance actions. Controls are offered only when the connected provider API supports them for that exact service/account and current state. Render supports suspend/resume where provider policy permits; Railway exposes start/stop for eligible deployments; Vercel exposes project pause/unpause. Cloudflare resources do not expose generic start/stop controls. Each action shows provider, account, project and service before confirmation; destructive actions require typing the service name. Progress is followed until the provider responds, and the **Operations log** tab keeps the history. Needs the matching API with migration 0012.
