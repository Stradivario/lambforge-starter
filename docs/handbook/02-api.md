# 2. API (`apps/api`)

```
src/main.ts                local entry (mode `local`): Bootstrap(AppModule) + export { LambforgeConfig }
src/main.api.ts            lambda `api`: imports modes/api.ts first, then main
src/main.subscriptions.ts  lambda `subscriptions`: modes/subscriptions.ts first
src/modes/                 the flags of each deployed mode (API_DOMAINS, TRUST_GATEWAY_USER_HEADER, SUBSCRIPTIONS_ONLY)
src/config.ts              LambforgeConfig: graphql path, port, CORS, pubsub
src/app/app.constants.ts   ENVIRONMENT (everything read from process.env), DOMAINS, serves(), today(), now()
src/app/app.context.ts     GraphqlContext, IUserType, roles
src/app/app.errors.ts      refusal / notFound / refuse - errors in the caller's language
src/app/app.module.ts      NatsModule + CoreModule + DatabaseModule + HealthModule + layers + domains + auth hooks
src/app/database/          connection + the document store (@database)
src/app/auth/              who is calling + permission maps + the audit map (@auth)
src/app/audit/             AuditLog - the activity trail (@audit)
src/app/notifier/          Notifier + NotificationDispatcher - the outbox (@notifier)
src/app/account/ admin/ forms/   domain `account`
src/app/todos/             domain `todos` (the example)
src/app/notifications/     domain `notifications`
e2e/                       Jest against the built bundles
```

## Bootstrap and modes

`CoreModule.forRoot(LambforgeConfig)` starts the HTTP server and mounts
`/graphql` locally. Deployed, the Lambforge runtime loads the bundle, applies
the exported `LambforgeConfig` to its own server and mounts the controllers -
which is why `main.ts` exports it and why `@gapi/core`, `@rxdi/*`, `graphql`
and `rxjs` are `external` in `lambforge.yaml` (the image ships them; a second
bundled copy breaks decorators and DI).

`app.module.ts` imports a domain's modules only when the process serves it
(`serves('todos')`): `ENVIRONMENT.DOMAINS` comes from `API_DOMAINS`, set by
the mode file. `api` = every domain; `subscriptions` = `notifications,todos`
(their pubsub controllers); `local` = every domain.

## Layers

Lowest first (`apps/api/eslint.config.mjs`): config -> database -> auth ->
audit -> notifier -> the domains. A file never imports a higher layer;
domains never import each other (each could become its own lambda). What two
domains need goes in a layer; data of another domain is read through
`Stores` by collection name (`admin.service.ts`, `todos.jobs.ts`).

## A domain

| File | Holds |
|---|---|
| `<d>.types.ts` | graphql-js types - the schema (with descriptions) |
| `<d>.controller.ts` | resolvers: thin, return the service's Observable |
| `<d>.pubsub.controller.ts` | subscriptions: the channel from the verified user |
| `<d>.service.ts` | the logic: form check, owner scope, audit, publish, notify |
| `<d>.records.ts` | the stored record (generated type + server fields), channel names |
| `<d>.jobs.ts` | what the daily job does for this domain |
| `<d>.module.ts`, `index.ts` | wiring; the entry point exports the module |

A service method's shape (`todos.service.ts`):

```ts
create(user: IUserType, input: ITodoInput): Observable<ITodo> {
  return this.check(user, values).pipe(              // validateForm(TODO_FORM, ...)
    switchMap(() => this.todos.insert({ id: randomUUID(), userId: user.id, ... })),
    this.audit.after(user, (t) => ({ action: 'TODO_CREATED', subject: t.title })),
    switchMap((todo) => this.publish(user, todo)),   // todos.<userId>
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

Registered in `app.module.ts` (`authProviders`): who is calling (per HTTP
request, and once per WebSocket), and may this role call this field. Default
deny; every mutation in the audit map. Details:
`docs/features/platform-auth.md`, skill `auth-permissions`.

## The daily job

The scheduler calls `runDailyJobs` (SYSTEM only) once a day; it is
idempotent (a person is reminded once a day) and also sweeps the
notification outbox. A new recurring job is a method called from it - never
a timer in the API (skill `cron-function`).

## Running it

`npx nx start api` (watch mode, `apps/api/.env`), playground at `/altair`
(development only). The schema as the gateway sees it: `{ _service { sdl } }`.
Health for the platform: the `HealthModule` checks in `app.module.ts`.
