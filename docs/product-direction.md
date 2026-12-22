# Offorodo Space — Vault-first product architecture

Status: approved product direction and implementation target. Features are delivered incrementally; this document does not claim every feature is already available.

## Product identity

Offorodo Space is a private, single-owner digital vault with controlled sharing and a curated public website.

The private vault is the source of truth. Every item belongs to the owner, starts private, and can be shared with selected people or deliberately published. Sharing with a person is separate from publishing on the public homepage.

The owner dashboard is a personal workspace, not a generic business CMS. Routine management must happen in the dashboard without editing source code or committing content to GitHub.

## Confirmed product decisions

- Private owner vault, with the ability to share selected items.
- One interconnected content library rather than isolated applications.
- Universal quick capture available throughout the dashboard.
- Public homepage content is selected and managed by the owner.
- Existing Vercel + Cloudflare Workers + D1 architecture remains the foundation.
- No mandatory paid services, payment card, R2 dependency, or always-on personal computer.
- Research and reuse mature open-source implementations when licences and architecture permit.

Details still to decide before implementing their respective modules: recipient access model (private links, invited accounts, or both); Papyra integration mode; exact folder/tag/collection organisation; and the default destination for quick-captured items.

## Owner vault navigation and capabilities

### Overview
- Recent items and activity.
- Quick capture.
- Favourites and pinned items.
- Storage and backup status when available.
- Recently edited content and shortcuts.

### Projects
- Add, edit, delete and reorder project cards.
- Project URL, repository URL, description, category, tags and preview image.
- Automatic preview generation where practical, with manual image fallback.
- Copy project and repository links; open external links safely.
- Private, unlisted and public visibility.
- Public projects are eligible for homepage curation; they are not automatically featured.

### Notes and Papyra
- Lightweight Markdown notes with create, edit, search, organise, export and delete.
- Papyra remains the writing application.
- Browse and select Papyra notes for optional public presentation.
- Public excerpts, cover images and metadata can be managed separately.
- Unpublishing must never delete the original Papyra note.
- Never expose all Papyra notes automatically.

### Pages and journal
- Long-form pages, documentation and personal wiki content.
- Private journal entries and daily logs.
- Optional publishing at the individual-item level.

### Bookmarks
- Save URLs with title, description, preview metadata, tags and read/unread state.
- Search, organise and group saved resources.

### Gallery and files
- Photo library, albums and selected public media.
- File library for documents, PDFs, images and attachments.
- Folder organisation, metadata, previews and secure downloads.
- File bytes must live outside D1 behind a storage adapter; D1 stores metadata and opaque storage references only.

### Collections and integrated library
- Cross-content collections can contain projects, notes, pages, bookmarks, photographs and files.
- Shared tags and search across content types.
- Collections can remain private, be shared, or be published as a public page.
- Avoid duplicating content merely to place it in more than one collection.

### Universal quick capture
- Capture a note, URL/bookmark, project, page, journal entry, photograph or file from anywhere in the dashboard.
- Set title, destination and tags immediately or organise later.
- All captured items are private by default.
- Default destination remains a product decision.

### Sharing
- Share selected items or collections with selected recipients.
- Permission levels: viewer, commenter and editor where supported by the content type.
- Revoke access and inspect active shares.
- Optional expiry and password protection for share links.
- Private sharing is distinct from public publication.
- Recipient access model is still to be selected.
- Enforce permissions in the API on every read and write; never rely on hidden UI links.

### Public publishing
- Homepage editor for selecting and ordering public sections.
- Select individual projects, notes, pages, albums, photographs and collections.
- Draft, preview and publish workflow.
- Unpublish content without deleting the private source.
- Per-item visibility and section visibility are separate controls.
- A public section must never expose private items merely because the section is enabled.
- Public routes return only public fields and content; private/unlisted metadata must not leak through API responses, page source, static generation, caches, logs or search indexes.

### Management and protection
- Publications and shared-items management.
- Trash with recoverable deletion.
- Global search, tags, favourites and activity history.
- Account password changes, session management and sign-out of other sessions.
- Account recovery, manual/scheduled backup, restore and full data export.
- Privacy-respecting public visitor insights, if they can be provided without unnecessary tracking.

## Architecture boundaries

- `offorodo-space`: Next.js frontend on Vercel; public website and authenticated owner dashboard.
- `offorodo-space-api`: Cloudflare Worker API, D1 schema/migrations, authentication, authorization and storage abstraction.
- `offorodo-space-worker`: temporary Codespaces job runner for bulk import/export, backups, restore and verification. It is not required for normal editing.
- Papyra: separate writing application; integrate through supported APIs or explicit import/export, never assume direct database access.
- Myvault and other open-source applications: reference/reuse candidates only after repository, licence, dependency, security and architecture review.
- Ignis/Obsidian hosting work is out of scope.

## Storage and hosting constraints

- D1 stores structured metadata, ownership, permissions and opaque storage references.
- Do not store large file bytes in D1.
- Continue evaluating the private Telegram storage adapter; it is not production-ready until upload, download, size limits, access control, integrity and recovery are tested.
- Do not introduce Cloudflare R2 or mandatory paid services.
- Do not require a laptop or always-on personal machine.

## Security requirements

- Real owner authentication before dashboard data is exposed.
- Server-side owner/resource authorization on every API operation.
- Secure HttpOnly cookies, CSRF/origin protection and appropriate session revocation.
- Passwords and share-link secrets must never be stored in plaintext.
- Rate-limit authentication, unlock and share-link attempts.
- Private and unlisted content must not appear in public responses or shared caches.
- File downloads must be authorised on every request and must not expose guessable storage URLs.
- Audit sensitive sharing, publication and security changes.

## Implementation strategy

Deliver vertical slices in small, reviewable commits:

1. Foundation: unified content model, owner-only access, projects CRUD and private-by-default visibility.
2. Publishing: public project reads, homepage curation and preview/publish/unpublish controls.
3. Personal library: notes, Papyra integration, pages, bookmarks, journal and cross-content collections.
4. Sharing: recipient model, secure links, permission checks and revocation.
5. Media: gallery, file metadata, storage adapter, upload/download and integrity verification.
6. Protection: Trash, backups, restore, export, account/session management and activity.
7. Refinement: universal search, quick-capture workflow, analytics and responsive polish.

For each major feature:
1. Audit the current implementation and API contract.
2. Research mature open-source repositories with working implementations.
3. Check licences, security posture, maintenance and dependency costs.
4. Identify reusable code and adapt it to the existing architecture.
5. Implement the smallest complete vertical slice and add tests.
6. Verify API authorization, migrations, frontend build and deployment before claiming completion.

Never replace working features or rewrite the entire product without a clear need. Never report a feature complete based only on a UI mockup or mocked API.
