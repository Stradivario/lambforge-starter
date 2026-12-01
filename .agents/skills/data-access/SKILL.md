---
name: data-access
description: How the API reaches MongoDB (and any other external service) - connection modules with forRoot and a lazy async factory that fails startup, tokens in their own file, the repository pattern (Mongo + in-memory twins), owner-scoped queries, secrets vs envSecrets, RxJS around driver promises. USE BEFORE adding a collection, a repository, an index, a new external connection (Redis, NATS, S3, RabbitMQ, an HTTP API), or when the pod is "Ready" but every query fails.
---

# Data access

Doc: `docs/features/connection-modules.md`. Code:
`apps/api/src/app/database/`, `apps/api/src/app/notes/*repository.ts`.

## Connections are modules

Every connection to an external service lives in its own module:

```ts
DatabaseModule.forRoot({ uri: ENVIRONMENT.MONGO_URI, persistence: ENVIRONMENT.PERSISTENCE })
```

- The provider is `lazy: true` with an async `useFactory`: `Bootstrap()`
  awaits it. No connection = the factory rejects = the app does not start =
  the pod fails its health check (instead of "Ready" but broken).
- Build the provider object INSIDE `forRoot`; write the connect logic inline
  in the factory. Never connect in `OnInit` (not awaited), never wrap the
  connect in a `try/catch` that only logs.
- The token and config interface live in `<name>.tokens.ts`, never in the
  module file (services import the token; the module imports the services).
- A provider that depends on a lazy one is lazy too (`notes.module.ts`).
- Add a `HealthModule` check for it in `app.module.ts`.
- Pool: `maxPoolSize: 5, minPoolSize: 0, maxIdleTimeMS: 60_000` - many warm
  pods must not pin idle connections.

NATS is such a module already (`NatsModule.forRoot({ startupTimeout })` from
`@rxdi/nats`, in `app.module.ts`): pub/sub for subscriptions today, and the
client (`NatsClientService`) for service-to-service messages when a second
service appears.

A new connection (Redis, S3...) copies `database/`: module + tokens + index,
registered in `tsconfig.json` paths, `aliases.cjs` and the ESLint layers
(below `auth`).

## Repositories

A feature never touches the driver from its service:

- `<feature>.tokens.ts` - the repository interface + `InjectionToken`.
- `mongo-<feature>.repository.ts` - the real one.
- `memory-<feature>.repository.ts` - the same contract in memory, used when
  `PERSISTENCE=memory` (development default, specs, e2e).
- The module picks: `useFactory: (db) => db ? new Mongo...(db) : new Memory...()`.

Rules:
- **Every method takes the owner / tenant id** and every query carries it.
- Return Observables: `defer(() => collection.find(...).toArray())`.
- Convert at the edge: `_id` -> `id` string, `Date` -> ISO string. The rest
  of the app never sees an `ObjectId`.
- An id that is not a valid `ObjectId` is "not found", not a crash.
- Collections are lowercase plural literals (`notes`). Indexes: create them
  in the Mongo repository's constructor path or a migration script, and name
  them in the feature doc.

## Configuration and secrets

- Everything from the environment is read once, in `app.constants.ts`
  (`ENVIRONMENT`) or `auth.config.ts`.
- Deployed: the `environment` secret is listed in BOTH `secrets` and
  `envSecrets` in `lambforge.yaml`; its keys are in `process.env` before the
  bundle loads. Values are pasted on the Lambforge dashboard, never committed.
- Local: `apps/api/.env` (from `.env.example`).
- MongoDB Atlas: connect it with the Lambforge Atlas connector (IP allowlist)
  and put the URI in the secret as `MONGO_URI`.

## Test

Service specs run over the memory repository (no mocking library). To check
the Mongo repository by hand: `PERSISTENCE=mongo MONGO_URI=mongodb://localhost:27017/starter npx nx start api`.

## Debug

| Symptom | Cause |
|---|---|
| The API exits at start with a Mongo error | the point of the module: fix `MONGO_URI` / the allowlist |
| `[database] in-memory persistence` in production logs | `NODE_ENV` is not `production` and `PERSISTENCE` is unset |
| Data disappears on restart | memory persistence |
| The API exits at start with a NATS timeout | NATS is not reachable: `npm run infra`, `NATS_SERVER_URI` |
