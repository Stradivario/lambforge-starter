# Connection modules (MongoDB, NATS)

**Status:** live 2026-11-30 · **Feature:** `connection-modules`

Every connection to an external service is made by a module during
`Bootstrap()`. If it cannot be made, the app does not start: the process
exits and the platform sees a failing pod - instead of a pod that is "Ready"
and fails every request.

## How it works

`DatabaseModule.forRoot({ uri, persistence })` provides the `Database` token
with a `lazy: true` async factory. `@rxdi/core` awaits such factories before
it creates controllers and services; a rejected factory fails the bootstrap.

| `PERSISTENCE` | `Database` | Used for |
|---|---|---|
| `mongo` (default when `NODE_ENV=production`) | the connected `Db` | production |
| `memory` (default otherwise) | `null` - repositories keep data in the process | development, specs, e2e |

**NATS** is the same kind of module: `NatsModule.forRoot({ servers,
startupTimeout })` (`@rxdi/nats`) is imported when `PUBSUB=nats` (the
default) and fails the bootstrap when no connection is made within
`NATS_STARTUP_TIMEOUT_MS`. After startup the client reconnects forever. With
`PUBSUB=memory` it is not imported and events stay in the process.

A feature's module turns the token into its repository
(`notes.module.ts`: Mongo when there is a `Db`, memory otherwise) - that
provider is `lazy: true` as well, because it depends on a lazy one.
`HealthModule` (`app.module.ts`) pings the database for the platform's
readiness probe and flushes NATS for its liveness probe.

## Files

- `apps/api/src/app/database/database.module.ts`, `database.tokens.ts`.
- `apps/api/src/app/app.constants.ts` - `PERSISTENCE`, `MONGO_URI`.
- `apps/api/src/app/notes/notes.module.ts` - the repository choice.

## Config

`MONGO_URI` (default `mongodb://localhost:27017/starter`; the database is the
one in the URI), `PERSISTENCE`, `NODE_ENV`; `PUBSUB`, `NATS_SERVER_URI`,
`NATS_SERVER_NAME`, `NATS_STARTUP_TIMEOUT_MS`.

## How to test

```bash
cd apps/api && npm run build:e2e
# must exit with an error within ~10 s (dead port):
PUBSUB=memory PERSISTENCE=mongo MONGO_URI=mongodb://127.0.0.1:1/x GRAPHQL_API_PORT=9391 node dist/local.js; echo "exit $?"
# must exit with an error after 3 s (dead NATS):
NATS_SERVER_URI=nats://127.0.0.1:1 NATS_STARTUP_TIMEOUT_MS=3000 GRAPHQL_API_PORT=9391 node dist/local.js; echo "exit $?"
# must start and log [database] connected (a local MongoDB):
PUBSUB=memory PERSISTENCE=mongo GRAPHQL_API_PORT=9391 node dist/local.js
```

## How to debug

`[database] connected to "<name>"` or `[database] in-memory persistence` is
logged once at start. A Mongo error at start is the feature working: fix the
URI, the credentials or the Atlas allowlist.

## Rules for a new connection

Skill `data-access`: own module + `<name>.tokens.ts`, provider built inside
`forRoot`, connect inline in the factory, never in `OnInit`, a health check.
