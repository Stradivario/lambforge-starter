---
name: data-access
description: How the API reaches MongoDB (and any other external service) - connection modules with forRoot and a lazy async factory that fails startup, tokens in their own file, the document store (`Stores`: one contract over MongoDB and process memory), records = generated types, owner-scoped queries, indexes, the replica-set reconnect, the MongoDB / NATS marketplace plugins, secrets vs envSecrets, RxJS around driver promises. USE BEFORE adding a collection, a repository, an index, a new external connection (Redis, NATS, S3, RabbitMQ, an HTTP API), or when the pod is "Ready" but every query fails.
---

# Data access

Doc: `docs/features/connection-modules.md`. Code:
`packages/server/src/database/` (`database.module.ts`, `database.tokens.ts`,
`mongo-stores.ts`, `memory-stores.ts`). Users: `todos/todos.service.ts`,
`notifier/notifier.service.ts`.

## Connections are modules

```ts
DatabaseModule.forRoot({ uri: ENVIRONMENT.MONGO_URI, persistence: ENVIRONMENT.PERSISTENCE })
```

- The provider is `lazy: true` with an async `useFactory`: `Bootstrap()`
  awaits it. No connection = the factory rejects = the app does not start =
  the pod fails its health check (instead of "Ready" but broken).
- Build the provider object INSIDE `forRoot`; the connect logic inline in
  the factory. Never connect in `OnInit` (not awaited), never a
  `try/catch` that only logs.
- Token + config interface in `<name>.tokens.ts`, never in the module file
  (services import the token; the module imports the services).
- A provider that depends on a lazy one is lazy too (`Stores`).
- A `HealthModule` check for it in `app.module.ts` (`database` = ping;
  `nats` = liveness).
- Pool: `maxPoolSize: 5, minPoolSize: 0, maxIdleTimeMS: 60_000`.
- A replica set reached through ONE address (a load-balanced Service,
  `directConnection=true`): the factory asks `hello`, reconnects to the
  members by name (`replicaSet=`) and logs `[database] replica set "<name>"`.
  Members that do not resolve from the pod: it stays on the single address
  and says why.

NATS is such a module too (`NatsModule.forRoot({ startupTimeout })` in
each app's `app.module.ts`, `PUBSUB=nats`). A new connection (Redis,
S3...) used by more than one app copies `packages/server/src/database/`:
module + tokens + `index.ts`, its export in `packages/server/src/index.ts`,
a row in `layers` of `packages/server/eslint.config.mjs` (below `auth`);
then `forRoot` in the `AppModule` of each app that needs it (and of
`apps/api`). Used by one app only: it stays in that app.

## The document store

A service never touches the driver:

```ts
constructor(@Inject(Stores) private stores: Stores) {}
private get todos() { return this.stores.collection<TodoRecord>('todos'); }

this.todos.find({ userId: user.id, done: false })
this.todos.findOne({ id, userId: user.id })
this.todos.insert(record)                      // insertIfAbsent(record) -> true when new
this.todos.update({ id, userId: user.id }, { done: true })   // first match, or null
this.todos.updateMany({ userId, id: { in: ids } }, { remindedOn: date })
this.todos.remove({ id, userId: user.id })     // the number removed
```

- ONE contract (`Collection<T>` in `database.tokens.ts`), two
  implementations: `MongoStores` and `MemoryStores` (`PERSISTENCE=memory`:
  development default, specs, e2e). A method added to one goes into both,
  with a case in `memory-stores.spec.ts`.
- `where` = equality on top-level fields or `{ in: [...] }`. Anything
  richer (search, ranges, sorting) happens in the service after an
  owner-scoped `find` (`byUrgency` in `TodosService.list`).
- **Every `where` carries the owner (`userId`)** - or the tenant (skill
  `multi-tenancy`) - unless the caller has just proven access to that record.
- **A record is the generated GraphQL type** + what never leaves the API:
  `TodoRecord = Omit<ITodo, '__typename' | 'overdue'> & { userId; remindedOn }`,
  stripped before sending (`sentTodo`). Dates are ISO strings; `id` is a
  string the app makes (`randomUUID()`, or a known id + `insertIfAbsent`
  when the same thing must never be created twice - `AccountService` for
  `users`).
- A new collection: its name in `COLLECTIONS`, its indexes in `INDEXES`
  (created at startup). One owner domain each; another domain may READ it
  through `Stores` (`TodoJobs` reads `users`), never import the owner.

## Configuration and secrets

- Everything from the environment is read once: `ENVIRONMENT` in
  `packages/server/src/base/constants.ts`, `AUTH_CONFIG` in
  `auth/auth.config.ts`. An app's own flags are set in its `src/mode.ts`,
  never in the secret.
- Deployed: the `environment` secret is in BOTH `secrets` and
  `envSecrets` of every app's `lambforge.yaml`; its keys are in `process.env`
  before the bundle loads. Values on the Lambforge dashboard, never in git.
  Changing a value restarts the lambdas that mount it - no redeploy.
- Local: `apps/api/.env` (from `.env.example`) - the one local process.
- Deployed MongoDB and NATS: the project's marketplace plugins
  (`npx gcli plugin:install --name mongodb-plugin` / `nats-plugin`):
  `MONGO_URI=mongodb://mongodb.<projectId>.svc.cluster.local:27017/<db>`,
  `NATS_SERVER_URI=nats://nats.<projectId>.svc.cluster.local:4222`.

## Test

Service specs run over `new MemoryStores()` (`notifier.service.spec.ts`), no
mocking library. The Mongo store by hand:
`PERSISTENCE=mongo MONGO_URI=mongodb://localhost:27017/starter npx nx start api`.
The pipeline e2e runs on a real MongoDB when `E2E_MONGO_URI` is set.

## Debug

| Symptom | Cause |
|---|---|
| The API exits at start with a Mongo error | the point of the module: fix `MONGO_URI` / the allowlist |
| `not primary and secondaryOk=false` | a replica set behind one address; look for `[database] replica set` in the log |
| `[database] in-memory persistence` in production | `NODE_ENV` is not `production` and `PERSISTENCE` is unset |
| Data disappears on restart | memory persistence |
| The API exits at start with a NATS timeout | NATS unreachable: `npm run infra`, `NATS_SERVER_URI`, or `PUBSUB=memory` locally |
| `'x' is a lazy provider ... must be lazy too` | a provider with `deps: [Database]` lacks `lazy: true` |
