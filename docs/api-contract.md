# Backend contract

The authority is `contract/openapi.json` in
[offorodo-space-api](https://github.com/offorodo/offorodo-space-api), explained in its
`contract/README.md`. `src/lib/api/contract/` holds copies of the fixtures used by the tests.

The matching API feature branch implements cookie login/session/logout, vault list/create, and
basic Markdown note list/create/detail routes. The frontend calls the Worker through a same-origin
Next.js rewrite configured with the server-only `API_ORIGIN` variable. Other dashboard modules,
public publishing, password-protected pages, uploads and Telegram storage are not implemented.
