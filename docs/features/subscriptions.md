# Subscriptions (live updates)

**Status:** live locally 2026-11-30, not yet deployed · **Feature:** `subscriptions`

The API pushes events to browsers over a WebSocket. The example: a note
created or deleted on one device appears (or disappears) on every other tab
and device of the same account, without a reload.

## How it works

```
 browser ──HTTPS──► gateway ──► api (private)        createNote -> NotesEvents
    │                                 │
    │                               NATS   subject notes.<userId>
    │                                 ▼
    └────WSS──────► api-subscriptions (public, WebSocket only) ──► that user's sockets
```

- **One source, two lambdas.** `apps/api/lambforge.yaml` switches on
  `API_MODE` at deploy time (`!switch`):

  | API_MODE | Lambda / route | Network | Entry | Serves |
  |---|---|---|---|---|
  | `api` | `api` / `api` | private | `src/main.api.ts` | queries + mutations for the gateway; trusts the `user` header |
  | `subscriptions` | `api-subscriptions` / `subscriptions` | public, GET only | `src/main.subscriptions.ts` | subscriptions only |
  | `local` (default) | - | - | `src/main.ts` | what `gcli start` runs: HTTP + WebSocket in one process |

  Each entry imports `src/modes/<mode>.ts` first, which sets the mode's flags
  (`TRUST_GATEWAY_USER_HEADER`, `SUBSCRIPTIONS_ONLY`) before the app reads the
  environment - the pod never has to be given `API_MODE`.
- **Why a second lambda:** the federation gateway does not proxy WebSockets,
  and the API behind it is private. Locally one process serves both, so
  nothing extra is started.
- **NATS in between.** `NotesService` publishes through `NotesEvents`
  (`PubSubService` over `@rxdi/nats`); the subscriptions lambda's pods
  subscribe to the subjects their sockets asked for. A subject per audience
  (`notes.<userId>`): the broker routes, nothing is filtered per socket.
- **Who a socket is.** The browser sends its Firebase ID token as a
  connection param; `auth/subscription-auth.ts` verifies it (always - the
  gateway rule does not apply to sockets) and the result is the context of
  every subscription on that socket. `@Subscribe` refuses a guest and picks
  the subject from the verified user id.
- **The subscriptions lambda is locked down:** no HTTP GraphQL route
  (`skipRouteRegistration`), and the resolver hook answers
  `Subscriptions only` to any query or mutation sent over the socket.
- **Frontend.** The effect `noteEvents$` listens with
  `note-events.subscription.graphql` once a signed-in viewer is known, and
  closes the socket whenever the viewer changes (a socket keeps the identity
  it connected with). The reducer applies events idempotently: the tab's own
  changes come back as events too.

## API

`subscription { noteEvents { type noteId note { ...NoteFragment } } }` -
`type` is `CREATED` or `DELETED`; `note` is null for `DELETED`. Role: USER.

## Files

- `apps/api/lambforge.yaml` - the `!switch` on `API_MODE`.
- `apps/api/src/main.ts`, `main.api.ts`, `main.subscriptions.ts`, `src/modes/`.
- `apps/api/src/config.ts` - `pubsub` (protocol, path `/subscriptions`,
  authentication token), `graphql.skipRouteRegistration`.
- `apps/api/src/app/app.module.ts` - `NatsModule.forRoot`, the NATS health check.
- `apps/api/src/app/auth/subscription-auth.ts`, `auth.providers.ts`
  (the subscriptions-only guard), `permissions/user.ts`.
- `apps/api/src/app/notes/notes.events.ts`, `notes.pubsub.controller.ts`,
  `notes.types.ts` (`NoteEvent`).
- `apps/frontend/src/app/core/base/` (`subscribe`), `core/providers/api`
  (`listen`, `resetSocket`), `core/providers/notes/subscriptions/`,
  `notes/store/` (`noteEvents$`, `noteEventReceived`).
- `scripts/deploy-lambdas.mjs` - targets `api` and `api-subscriptions`.

## Config

| Key | Default | Meaning |
|---|---|---|
| `PUBSUB` | `nats` | `memory` = this process only (specs, e2e, a single local process) |
| `NATS_SERVER_URI` | `nats://localhost:4222` | deployed: `nats://nats.<projectId>.svc.cluster.local:4222` (the marketplace `nats-plugin`) |
| `NATS_STARTUP_TIMEOUT_MS` | `30000` | no NATS within this time = the app does not start |
| `GRAPH_WS_URL` (frontend build) | `ws://localhost:9000/subscriptions` | deployed: `wss://functions.lambforge.com/<projectId>/subscriptions` |

Local NATS: `npm run infra` (docker). Without docker: `PUBSUB=memory` in
`apps/api/.env`.

## How to test

```bash
npx nx test api            # notes.service.spec: what is published, on which channel
npm run e2e:api            # subscriptions.e2e-spec: real tokens, real WebSocket
E2E_NATS_URI=nats://localhost:4222 npm run e2e:api   # + two processes over NATS
npx nx test frontend       # reducer: idempotent events
npx nx e2e frontend -- notes.spec.ts -g live
```

By hand: `npm start`, sign in at http://localhost:1234/notes in two windows,
add a note in one.

## How to debug

Skill `subscriptions`, table *Debug*. Useful: the browser's network tab
(WS frames: `connection_ack`, `start`, `data`), the API log
(`[auth] rejected token`, `[notes] event not published`), NATS monitoring at
http://localhost:8222 (`/subsz?subs=1` lists the subjects in use).

## Security model

- A socket's identity is its verified token; a `user` param or header is
  never trusted on the public lambda.
- A user can only reach the subject built from their own verified id; ids
  are stripped of NATS separators and wildcards.
- The permission map must list the subscription (default deny), and the
  subscriptions lambda serves nothing else.

## Known limits

- A token is checked when the socket connects, not again while it stays
  open: a signed-out or disabled account keeps receiving its own events
  until the socket closes.
- Events are best effort (no replay): a client that was offline reloads the
  list.
- Not yet run on Lambforge from this repo; the split mirrors legends'
  `backend` / `backend-subscriptions`.
