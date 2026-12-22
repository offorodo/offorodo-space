# Backend contract

The authority is `contract/openapi.json` in
[offorodo-space-api](https://github.com/offorodo/offorodo-space-api), explained in its
`contract/README.md`. `src/lib/api/contract/` holds copies of the fixtures used by the tests.

The API serves only `GET /health` and `GET /api/v1/status` today. The dashboard types in
`src/lib/api/types.ts` are a frontend proposal and are not part of the contract.
