# Article reader

`/read/:bookmarkId` (owner only), opened from a bookmark's More menu. Extraction runs in the Worker on first open.

## Deploy, in order
1. API: follow `offorodo-space-api/docs/reading-library.md` (BLOB_READ_WRITE_TOKEN for the private store).
2. Back up D1, then `npx wrangler d1 migrations apply offorodo-space-db --remote` (0017 if pending, and 0018).
3. `npm ci && npx wrangler deploy` (new dependencies: linkedom, @mozilla/readability).
4. Deploy the frontend. It needs the existing `API_ORIGIN`.

## Limits
- Pages over 3 MB, non-HTML, JavaScript-only, sign-in and paywalled pages are refused. No cookies are ever sent to sites.
- SSRF: http(s) on default ports, no IP literals or internal names, checked on each redirect. DNS answers are not resolved; do not give this Worker private-network bindings.
- Parsing large pages can exceed the Workers Free CPU limit (10 ms). Watch for error 1102.
- Images load from the original site.
