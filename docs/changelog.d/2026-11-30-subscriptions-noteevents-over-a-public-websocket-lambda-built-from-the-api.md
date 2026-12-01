## 2026-11-30 - subscriptions: noteEvents over a public WebSocket lambda built from the API source, NATS pub/sub

**Feature:** subscriptions · **Type:** feat

- GraphQL subscriptions work end to end. `apps/api` is one source deployed
  as two lambdas, picked by `API_MODE` through `!switch` in its
  `lambforge.yaml` (the legends `backend` pattern): `api` (private subgraph,
  `src/main.api.ts`) and `api-subscriptions` (public, WebSocket only, route
  `subscriptions`, `src/main.subscriptions.ts`). `local` (`src/main.ts`)
  serves HTTP and WebSocket in one process, so local development starts one
  thing. This replaces the earlier two-entry setup that had no subscription.
- NATS is the default pub/sub (`PUBSUB=nats`, `NatsModule.forRoot` with
  `startupTimeout` - no NATS, no start; `PUBSUB=memory` for specs and e2e).
  `npm run infra` starts a local NATS (`docker-compose.yml`).
- Example: `noteEvents` - `NotesService` publishes `CREATED` / `DELETED` on
  the subject `notes.<userId>` (`notes.events.ts`);
  `notes.pubsub.controller.ts` gives each socket only its own user's subject.
- A socket is authenticated by its own token (`auth/subscription-auth.ts`,
  connection params), in every mode; the subscriptions lambda has no HTTP
  GraphQL route and refuses queries and mutations (`Subscriptions only`).
- Frontend: `BaseGraphqlService.subscribe`, `ApiProvider.listen` /
  `resetSocket`, `note-events.subscription.graphql`, the effect `noteEvents$`
  and an idempotent `noteEventReceived` reducer case - notes changed on
  another tab or device appear live.
- `scripts/deploy-lambdas.mjs` and the deploy workflow deploy four lambdas and
  build the web app with `GRAPH_WS_URL`. `FIREBASE_JWKS_URL` (default
  Google's keys) lets the e2e suite verify tokens it signs itself.
- **Test:** `npm run verify`; `E2E_NATS_URI=nats://localhost:4222 npm run e2e:api`
  for the two-process case; `npx nx e2e frontend -- notes.spec.ts -g live`.
- **Debug:** skill `subscriptions` (*Debug*); API log `[auth] rejected token`
  and `[notes] event not published`; WS frames in the browser's network tab;
  NATS subjects at http://localhost:8222/subsz?subs=1.
- **Verification:** on 2026-11-30: lint + typecheck clean in 4 projects; unit
  specs 35 passed (api 17, shared 3, gateway 5, frontend 10); API e2e 21
  passed with `E2E_NATS_URI` set (20 + the case where `dist/api.js` publishes
  and a socket on `dist/subscriptions.js` receives over the local NATS);
  Playwright 18 passed (desktop + phone, incl. live events over a mocked
  WebSocket); `gcli validate` 4 units, 0 errors; `npm start` with
  `PUBSUB=nats` served :9000 and :1234; the API exited 1 against a dead NATS.
  NOT run: a deploy to Lambforge, and a real browser sign-in with two windows.
