# Backend contract

## Verified (offorodo-space-api @ a553d6d)
| Endpoint | Response |
|---|---|
| `GET /health` | `{ ok, service, version }` |
| `GET /api/v1/status` | `{ ok, api, database }`; `503` if D1 unavailable |
| any other `/api/*` | `501 { error: { code: "NOT_IMPLEMENTED", message } }` |

Errors use `{ error: { code, message } }`. CORS allows credentials only for origins in the API's `ALLOWED_ORIGINS`.

## Required, not yet implemented (proposed)
The frontend calls none of these yet; the mock adapter stands in.
- `POST /api/v1/auth/login` `{ username, password }` -> `Session`, sets an HttpOnly, Secure, SameSite cookie. Needs rate limiting.
- `GET /api/v1/auth/session` -> `Session`, or `401`.
- `POST /api/v1/auth/logout` -> `204`.
- `GET /api/v1/dashboard` -> `DashboardData` (see `src/lib/api/types.ts`), or per-module summary endpoints for notes, files, bookmarks, tasks, activity, storage, jobs and backups.
- `ALLOWED_ORIGINS` must include the Vercel and local frontend origins.
