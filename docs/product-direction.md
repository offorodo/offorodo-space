# Offorodo Space — Product Direction

Status: implementation target, not a claim of completed functionality.

## Product

Offorodo Space is a personal website and content hub with a public-facing site and a private owner dashboard. It is not an Obsidian hosting project or a full knowledge-management application.

## Required experiences

### Public website
- Home page with an introduction and featured content.
- Projects directory with descriptions, screenshots, repository links and live URLs.
- Public notes/articles selected by the owner.
- Public photo albums and selected media.
- Individual public content pages.

### Content visibility
Every page, note, project, album and file must have an explicit visibility policy:
- `public`: readable without signing in.
- `password`: readable after unlocking that individual item with its password.
- `private`: readable only by the authenticated owner.

Visibility must be enforced by the API for both metadata and file bytes. Hiding links or UI elements is not access control. Passwords must be hashed; protected access must use short-lived, revocable sessions or equivalent server-validated grants. Rate-limit unlock attempts. Do not expose private content in public API responses, page source, static generation, caches, logs or search indexes.

### Owner dashboard
A separately authenticated owner dashboard manages:
- Overview
- Pages
- Notes
- Projects
- Gallery
- Files
- Settings

All routine content management must happen through the dashboard, without editing source code or committing to GitHub.

### Simple notes
Notes are intentionally lightweight:
- title, plain text or Markdown body
- optional folder/category and tags
- optional attachments
- visibility policy
- created/updated timestamps

Do not build graph views, backlinks, plugin systems, block editors or Obsidian vault compatibility as part of this product.

## Architecture boundaries

- `offorodo-space`: Next.js frontend on Vercel; public pages and owner dashboard. It talks to the API only.
- `offorodo-space-api`: Cloudflare Worker API, D1 schema/migrations, authentication, authorization and storage abstraction. This is the authority for permissions and content.
- `offorodo-space-worker`: temporary Codespaces job runner for bulk import/export, backups, restore and verification. Not required for normal page or note editing.
- `Myvault`: reference-only source for reusable UI ideas/components after license and dependency review. Do not import its PostgreSQL/Prisma/Better Auth backend into this architecture.
- `obs-web` and the former Ignis/Obsidian hosting effort are out of scope. Do not add dependencies, routes, branding or deployment steps for that abandoned project.

## Storage constraints

- Use Cloudflare D1 for structured metadata.
- Continue evaluating the private Telegram storage adapter for file bytes; do not assume it is production-ready until upload, download, size limits, access control, integrity and recovery are tested.
- Do not introduce Cloudflare R2 or a mandatory paid service.
- Do not require a laptop or always-on personal machine.
- Never store file bytes in D1; store opaque storage references and metadata only.

## Security requirements

- Real owner authentication before exposing dashboard data.
- Server-side owner/resource authorization on every API operation.
- Secure, HttpOnly, Secure, SameSite cookies and CSRF/origin protection as appropriate to the existing API contract.
- Password hashing with a modern password-hashing algorithm; never store plaintext page passwords.
- Rate limiting for authentication and page unlock endpoints.
- No secrets in frontend bundles, public environment variables, Git history or logs.
- Protected/private file downloads must be authorized on every request and must not use guessable public storage URLs.
- Public pages may be cached only when their content is confirmed public. Protected and private responses must not be shared-cacheable.

## Implementation order

1. Read-only audit of all three active repositories, contracts, migrations, tests and deployment configuration.
2. Finalize the content, visibility, authentication and file-storage API contracts.
3. Implement and test real owner authentication and authorization.
4. Implement content CRUD and public page rendering.
5. Implement per-item password protection and private access.
6. Implement dashboard management for pages, notes, projects, albums and files.
7. Integrate and verify file storage, media delivery, backups and restore.
8. Run cross-repository contract, security, build, integration and mobile-responsive tests before production deployment.

## Current known baseline (from repository documentation)

On this feature branch, the frontend now has a public landing page, a separate `/dashboard` route, a real API adapter for cookie login/session/logout, and basic private vault/note creation and reading. The API branch implements those routes with CSRF/origin checks, a required password pepper, login throttling and failed-login audit events. The worker protocol remains unimplemented in the API; public publishing, per-page passwords, projects/gallery, file-byte storage, note editing/deletion, backups and deployment are still outstanding. The Codespaces worker remains mock-tested only.

## Delivery rules

- Work in small, reviewable commits and use feature branches.
- Update the authoritative API OpenAPI contract and its fixtures whenever routes or schemas change.
- Keep frontend types and worker contract fixtures synchronized with the authoritative contract.
- Add tests for authorization boundaries, visibility transitions, password lockout/rate limits, file access and cache behavior.
- Never report a feature as complete based only on UI implementation or mocked tests.
- Do not deploy publicly until authentication and access control are implemented and verified.
