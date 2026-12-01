# End-to-end tests

**Status:** live 2026-11-30 · **Feature:** `e2e`

Two suites, each hermetic (no internet, no database, no real sign-in):

| Suite | Runner | Subject | Command | Time |
|---|---|---|---|---|
| API | Jest, `apps/api/e2e/*.e2e-spec.ts` | the BUILT bundles as real servers | `npm run e2e:api` | ~5 s + build |
| Browser | Playwright, `apps/frontend/e2e/*.spec.ts` | the real app in Chromium, GraphQL mocked | `npm run e2e:frontend` | ~10 s |

## API suite

`e2e/support/api-server.ts` spawns one of the three built entries -
`dist/api.js` (trusts the gateway's `user` header), `dist/subscriptions.js`
(WebSocket only) or `dist/local.js` (HTTP + WebSocket, verifies Bearer
tokens) - on a free port with `PERSISTENCE=memory` and `PUBSUB=memory`, waits for `{ _service { sdl } }` and
talks GraphQL over HTTP. `asUser('ada')` builds the header the gateway would
forward; `support/token-issuer.ts` signs real ID tokens (its own key,
served as a JWKS the API is pointed at) and `support/subscription-client.ts`
speaks GraphQL over a WebSocket. With `E2E_NATS_URI` set, one more case runs
the deployed shape: `api` and `subscriptions` as two processes over NATS.
Covered: subscriptions (delivery to the owner only, guests / expired /
foreign tokens refused, the WebSocket-only lambda locked down), notes CRUD, ownership between users, validation messages,
probes for guests, default deny, forged headers, admin from a verified email.

## Browser suite

Playwright starts Parcel on :1234 (or reuses it). `e2e/support/graphql-mock.ts`
answers `**/graphql` from an in-memory state per test and records every
mutation, so specs assert the exact payload; it also plays the WebSocket
(`state.push` delivers a subscription event). Projects: `desktop` (1280x800)
and `phone` (Pixel 7). Covered: public landing, not-found, the sign-in gate,
list, create (payload + form reset), client-side validation without a
request, two-step delete, a refused delete, live updates from another device.

## Files

`apps/api/jest.e2e.config.cjs`, `apps/api/e2e/`,
`apps/frontend/playwright.config.ts`, `apps/frontend/e2e/`,
`tools/jest/preset.cjs`.

## How to debug

- API: a server that fails to start prints its own output in the error.
- Browser: `npx playwright show-trace apps/frontend/test-results/<test>/trace.zip`.
- `Executable doesn't exist`: `npx playwright install chromium`
  (`@playwright/test` is pinned; its browser build is tied to the version).

## Known limits

The two suites do not meet: no test drives the browser against the real API
and a real sign-in (Firebase cannot be driven headlessly). The contract
between them is the generated introspection.
