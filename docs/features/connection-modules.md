# Connection modules (MongoDB, NATS, mail, push) and the document store

**Status:** built 2026-12-02 · **Feature:** `connection-modules` · skill
`data-access`.

Every connection to an external service is made by a module during
`Bootstrap()`. If it cannot be made, the app does not start: the process
exits and the platform sees a failing pod - instead of a pod that is "Ready"
and fails every request. On top of the database sits ONE small store
contract, so a service never knows whether it talks to MongoDB or to memory.

## How it works

`DatabaseModule.forRoot({ uri, persistence })` (`app.module.ts`) provides:

- `Database` - a `lazy: true` async factory. `@rxdi/core` awaits it before it
  creates controllers and services; a rejected factory fails the bootstrap.
  With `mongo` it connects (pool 5, no idle connections, 10 s server
  selection), follows a replica set (below), creates the indexes
  (`INDEXES` in `mongo-stores.ts`, idempotent) and returns the `Db`. With
  `memory` it returns `null`.
- `Stores` - `deps: [Database]`, so `lazy: true` as well: `MongoStores` over
  the `Db`, or `MemoryStores` when it is `null`.

| `PERSISTENCE` | Default when | Store |
|---|---|---|
| `mongo` | `NODE_ENV=production` | `MongoStores` |
| `memory` | otherwise (development, specs, e2e) | `MemoryStores` - lost on restart, not shared between replicas |

**The store contract** (`database.tokens.ts`): `stores.collection<T>(name)`
-> `find`, `findOne`, `insert`, `insertIfAbsent`, `update` (first match),
`updateMany`, `remove`; every method returns an Observable. `where` is
equality on top-level fields or `{ in: [...] }`. Documents have a string
`id`; the record types are the generated GraphQL types plus server-only
fields (`TodoRecord = ITodo + userId + remindedOn`). Collections are listed in
`COLLECTIONS`: `users`, `todos`, `activity`, `notifications`,
`notification_events`, `notification_preferences`, `push_subscriptions` -
one owner domain each; another domain may READ one through `Stores`, never
import its code.

RULE: every `where` carries the owner (`userId: user.id`). A store never
reads or changes by id alone unless the caller just proved access to that
record (the admin panel reads everything on purpose, after its ADMIN check).

**Replica sets.** A MongoDB with several members is often reached through
ONE address (a Service that load-balances across members). Each operation
would land on any member, and on a secondary fail with `not primary and
secondaryOk=false`. So after connecting, the factory asks `hello` for the
set's name and members; when the URI has no `replicaSet`, it reconnects with
`<every member>/...?replicaSet=<name>` (credentials, database and options
kept, `directConnection` dropped) and the driver follows the primary, also
across fail-overs. If the members' names do not resolve from the pod, it
stays on the single address and logs why. A standalone server is used as is.

**NATS** is the same kind of module: `NatsModule.forRoot({ servers,
startupTimeout })` (`@rxdi/nats`) is imported when `PUBSUB=nats` (the
default) and fails the bootstrap when no connection is made within
`NATS_STARTUP_TIMEOUT_MS`. After startup the client reconnects forever. With
`PUBSUB=memory` it is not imported and events stay in the process.

**Mail and push** are configured in `NotifierModule.forRoot({ resendApiKey,
from, vapid })`: `ResendMailer` with a key, `LogMailer` without;
`WebPusher` with VAPID keys, `NoPusher` without (`notifications.md`).

**Health.** `HealthModule` (`app.module.ts`): readiness = `db.command({ ping: 1 })`
(nothing to check in memory); liveness = NATS connected + `flush()`.

## Files

- `packages/server/src/database/database.module.ts` - the factories.
- `packages/server/src/database/database.tokens.ts` - `Database`, `Stores`,
  `Collection`, `Where`, `COLLECTIONS`.
- `packages/server/src/database/mongo-stores.ts` (+ `INDEXES`),
  `memory-stores.ts` (+ `memory-stores.spec.ts`).
- `packages/server/src/notifier/notifier.module.ts`, `mailers.ts`, `pushers.ts`.
- `packages/server/src/base/constants.ts` - `PERSISTENCE`, `MONGO_URI`, `PUBSUB`, `NATS_*`.
- `docker-compose.yml` - local NATS (and MongoDB with `--profile mongo`).

## Config

`MONGO_URI` (default `mongodb://localhost:27017/starter`; the database is the
one in the URI), `PERSISTENCE`, `NODE_ENV`; `PUBSUB`, `NATS_SERVER_URI`,
`NATS_SERVER_NAME`, `NATS_STARTUP_TIMEOUT_MS`. Deployed, all of them come
from the `environment` secret.

## A new collection

1. Its name in `COLLECTIONS`, its indexes in `INDEXES` (the owner first:
   `{ userId: 1, createdAt: -1 }`).
2. A record type: the generated type + server-only fields, in the domain
   (`<domain>.records.ts`).
3. `this.stores.collection<MyRecord>('my_things')` in the service; every
   `where` with `userId: user.id`.

A new connection (Redis, S3, an HTTP API): its own module + `<name>.tokens.ts`
(in `packages/server` when more than one app uses it, `forRoot` in each
app's `AppModule`),
the provider built inside `forRoot`, the connect inline in the lazy factory
(never in `OnInit`), a health check. Skill `data-access`.

## How to test

```bash
npx nx test @starter/server -- memory-stores
cd apps/api && npm run build:e2e   # dist/local.js; each app's own bundle starts the same way
# must exit with an error within ~10 s (dead port):
PUBSUB=memory PERSISTENCE=mongo MONGO_URI=mongodb://127.0.0.1:1/x GRAPHQL_API_PORT=9391 node dist/local.js; echo "exit $?"
# must exit with an error after 3 s (dead NATS):
NATS_SERVER_URI=nats://127.0.0.1:1 NATS_STARTUP_TIMEOUT_MS=3000 GRAPHQL_API_PORT=9391 node dist/local.js; echo "exit $?"
# must start and log [database] connected (a local MongoDB: docker compose --profile mongo up -d):
PUBSUB=memory PERSISTENCE=mongo GRAPHQL_API_PORT=9391 node dist/local.js
```

## How to debug

`[database] connected to "<name>"` or `[database] in-memory persistence (no
MongoDB)` is logged once at start. A Mongo error at start is the feature
working: fix the URI, the credentials or the Atlas allowlist.

Replica set: `[database] replica set "<name>": <members>` = the API follows
the primary. `... members unreachable (...); staying on ...` = the members'
names do not resolve from the pod: put every member and `replicaSet=<name>`
into `MONGO_URI` yourself. `not primary` / `NotPrimaryNoSecondaryOk` in a
lambda's log, or a health check flapping, = the API is on one address of a
replica set.

`'x' is a lazy provider ... must be lazy too` at start = a provider with
`deps: [Database]` (or `Stores`) without `lazy: true`.
