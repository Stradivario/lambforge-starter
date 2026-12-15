# 2. API (one app per lambda)

The API is several apps - one per lambda - on one package of layers:

```
apps/<app>/                   account | admin | todos | notifications (private subgraphs), subscriptions (public WebSocket)
  src/mode.ts                 the app's flags (TRUST_GATEWAY_USER_HEADER, NOTIFICATION_DELIVERY, SUBSCRIPTIONS_ONLY), imported FIRST
  src/config.ts               LambforgeConfig: graphql path, port, CORS, pubsub
  src/app.module.ts           NatsModule (PUBSUB=nats) + CoreModule.forRoot(LambforgeConfig) + DatabaseModule + HealthModule + the layers it needs + its domain module(s); providers authProviders
  src/main.ts                 Bootstrap(AppModule) + export { LambforgeConfig }
  src/index.ts                the app's module(s), for the local apps/api
  src/<domain>/               the domain (apps/todos/src/todos/; account has account/ + forms/)
  lambforge.yaml, package.json (@starter/<app>), build.sh, project.json
packages/server/src/          @starter/server - the layers, lowest first:
  base/                       ENVIRONMENT (constants.ts: everything read from process.env, today(), now()), context.ts (GraphqlContext, IUserType), errors.ts (refusal / notFound / refuse)
  database/                   connection + the document store
  auth/                       who is calling + permission maps + the audit map + the socket's auth
  changes/                    LiveChanges - "this changed, by id" (Change, changesChannel, ChangesModule)
  audit/                      AuditLog - the activity trail (tells Activity CREATED)
  notifier/                   Notifier + NotificationDispatcher - the outbox; the Notification type
apps/api/                     LOCAL ONLY, never deployed: src/app.module.ts imports every app's module (+ /altair, /voyager in development); e2e/ (Jest against the built bundles)
```

## Bootstrap and flags

`CoreModule.forRoot(LambforgeConfig)` starts the HTTP server and mounts
`/graphql` locally. Deployed, the Lambforge runtime loads the bundle, applies
the exported `LambforgeConfig` to its own server and mounts the controllers -
which is why `main.ts` exports it and why `@gapi/core`, `@rxdi/*`, `graphql`
and `rxjs` are `external` in `lambforge.yaml` (the image ships them; a second
bundled copy breaks decorators and DI).

Each app's `main.ts` imports `./mode` first: the flags are set before any
module reads `ENVIRONMENT`, so the pod is never given a mode variable. The
subgraphs set `TRUST_GATEWAY_USER_HEADER=true`; `apps/notifications` also
`NOTIFICATION_DELIVERY=listener` (the outbox listener); `apps/subscriptions`
`SUBSCRIPTIONS_ONLY=true` and `TRUST_GATEWAY_USER_HEADER=false`; `apps/api`
`NOTIFICATION_DELIVERY=here`. No shared bootstrap helper: the same
`AppModule` lines in several apps are accepted on purpose - an app imports
only the layers it uses (one that notifies needs `NotifierModule.forRoot`).

## Layers

Lowest first (`layers` in `packages/server/eslint.config.mjs`): base ->
database -> auth -> changes -> audit -> notifier, then the apps. A file never
imports a higher layer; apps never import each other. What two apps need
goes in a layer (only that: an app's own code stays in the app); data of
another app is read through `Stores` by collection name
(`admin.service.ts`, `todos.jobs.ts`). Inside an app imports are relative;
from outside only `@starter/server` and `@starter/shared`.

## A domain

| File | Holds |
|---|---|
| `<d>.types.ts` | graphql-js types - the schema (with descriptions); a type two apps serve lives in `packages/server` instead |
| `<d>.controller.ts` | resolvers: thin, return the service's Observable |
| `<d>.service.ts` | the logic: form check, owner scope, audit, tell (`LiveChanges`), notify |
| `<d>.records.ts` | the stored record (generated type + server fields) |
| `<d>.jobs.ts`, `<d>.jobs.responder.ts` | what the daily job does for this app, and its NATS responder |
| `<d>.module.ts`, `index.ts` | wiring; the entry point exports the module |

Subscriptions are not in the domain: they live in `apps/subscriptions`
(`changes.subscription.ts`: the channel from the verified user). A domain
only TELLS who sees what it changed - kind and ids, never the data:
`this.changes.tell([user.id], { kind: 'Todo', action, ids: [todo.id] })`;
the browsers read it again through their own queries
(`docs/features/subscriptions.md`).

A service method's shape (`apps/todos/src/todos/todos.service.ts`):

```ts
create(user: IUserType, input: ITodoInput): Observable<ITodo> {
  return this.check(user, values).pipe(              // validateForm(TODO_FORM, ...)
    switchMap(() => this.todos.insert({ id: randomUUID(), userId: user.id, ... })),
    this.audit.after(user, (t) => ({ action: 'TODO_CREATED', subject: t.title })),
    switchMap((todo) => this.publish(user, todo, 'CREATED')), // changed { kind: 'Todo', ids }
  );
}
```

## The document store

`@Inject(Stores) private stores: Stores`, then
`this.stores.collection<TodoRecord>('todos')` -> `find / findOne / insert /
insertIfAbsent / update / updateMany / remove`, each an Observable. The same
contract over MongoDB and memory (`PERSISTENCE`). Every `where` carries
`userId: user.id`: another person's record answers "not found".
`docs/features/connection-modules.md`.

## RxJS first

Services return Observables; resolvers return them as they are
(`@gapi/core` subscribes). Promise APIs are wrapped where they are called
(`defer(() => promise)`), chained with `switchMap` / `concatMap`, run in
parallel with `forkJoin`, failures handled with `catchError`. A failure is
`throwError(() => refusal(user.lang, key))` or a `throw` inside `map`. A
Promise appears only where a framework hook demands one (`ON_REQUEST_HANDLER`
in `auth.providers.ts`, a lambda's default export), converted at the very end
with `firstValueFrom`. No `async` / `await` in services.

## Errors and texts

Never a literal user-facing sentence: `refusal(user.lang, 'error.admin-only',
undefined, 'forbidden')`, `notFound(user.lang, 'thing.todo')` -
`@starter/shared` messages in the caller's language (`x-lang`).

## Dependency injection

- Classes are injected by constructor type (`constructor(private audit: AuditLog)`).
- Values and interfaces by token: `@Inject(Stores) private stores: Stores`.
- A connection is a `lazy: true` async factory; a provider with
  `deps: [Database]` is lazy too. `Bootstrap()` waits for both.
- `Container.get(X)` only outside DI (permission validators, scripts).

## Authorization

Registered in each app's `app.module.ts` (`authProviders` from
`@starter/server`): who is calling (per HTTP
request, and once per WebSocket), and may this role call this field. Default
deny; every mutation in the audit map. Details:
`docs/features/platform-auth.md`, skill `auth-permissions`.

## The daily job

The scheduler asks `starter.jobs.daily` over NATS (request / reply) once a
day; `TodoJobsResponder` in `apps/todos` answers (`@NatsCall`, a queue
group: one pod). The job is idempotent (a person is reminded once a day) and
also sweeps the notification outbox. A new recurring job is a responder in
the app that owns the data + a line in `JOBS` of `apps/scheduler/src/main.ts`
- never a timer in an app (skill `cron-function`).

## Running it

`npx nx start api` (watch mode, `apps/api/.env`: every app's module in one
process on :9000, HTTP + WebSocket), playground at `/altair` (development
only). The schema as the gateway sees it: `{ _service { sdl } }` on an
app's own bundle (`apps/api/e2e/composition.e2e-spec.ts` checks they
compose). Health for the platform: the `HealthModule` checks in each app's
`app.module.ts`.
