# 2. API (`apps/api`)

```
src/main.ts              local entry: Bootstrap(AppModule) + export { LambforgeConfig }
src/main.api.ts          lambda `api`: imports modes/api.ts first, then main
src/main.subscriptions.ts lambda `api-subscriptions`: modes/subscriptions.ts first
src/modes/               the flags of each deployed mode
src/config.ts            LambforgeConfig: graphql path, port, CORS, pubsub
src/app/app.constants.ts ENVIRONMENT - everything read from process.env
src/app/app.context.ts   GraphqlContext, IUserType, roles
src/app/app.module.ts    NatsModule + CoreModule + DatabaseModule + HealthModule + features + auth hooks
src/app/database/        the MongoDB connection module (@database)
src/app/auth/            who is calling + permission maps (@auth)
src/app/notes/           a feature module (@notes)
e2e/                     Jest against the built bundle
```

## Bootstrap

`CoreModule.forRoot(LambforgeConfig)` starts the HTTP server and mounts
`/graphql` locally. Deployed, the Lambforge runtime loads the bundle, applies
the exported `LambforgeConfig` to its own server and mounts the controllers -
which is why `main.ts` exports it and why `@gapi/core`, `@rxdi/*`, `graphql`
and `rxjs` are `external` in `lambforge.yaml` (the image ships them; a second
bundled copy breaks decorators and DI).

## A feature module

| File | Holds |
|---|---|
| `<f>.types.ts` | graphql-js types - the schema |
| `<f>.controller.ts` | resolvers: thin, return the service's Observable |
| `<f>.pubsub.controller.ts` | subscriptions: pick the channel from the verified user |
| `<f>.events.ts` | what the feature publishes, and on which channel |
| `<f>.service.ts` | the logic; `Boom` errors with actionable messages |
| `<f>.tokens.ts` | the repository interface + its injection token |
| `mongo-<f>.repository.ts`, `memory-<f>.repository.ts` | storage, same contract |
| `<f>.module.ts`, `index.ts` | wiring; the entry point exports the module |

## RxJS first

Services and repositories return Observables; resolvers return them as they
are (`@gapi/core` subscribes). Promise APIs are wrapped where they are called:

```ts
list(ownerId: string): Observable<NoteRecord[]> {
  return defer(() => this.notes.find({ ownerId }).sort({ createdAt: -1 }).toArray())
    .pipe(map((docs) => docs.map(toRecord)));
}
```

A failure is `throwError(() => Boom.badRequest(...))` or a `throw` inside
`map`. A Promise appears only where a framework hook is typed to return one
(`ON_REQUEST_HANDLER` in `auth.providers.ts`), converted at the very end.

## Dependency injection

- Classes are injected by constructor type (`constructor(private notesService: NotesService)`).
- Values and interfaces by token: `@Inject(NotesRepository) private repository: NotesRepository`.
- A connection is a `lazy: true` async factory; whatever depends on it is
  lazy too. `Bootstrap()` waits for both.
- `Container.get(X)` only outside DI (permission validators, scripts).

## Authorization

Registered in `app.module.ts` (`authProviders`): who is calling (per HTTP
request, and once per WebSocket), and may this role call this field. Default deny. Details:
`docs/features/platform-auth.md`, skill `auth-permissions`.

## Running it

`npx nx start api` (watch mode, `.env`), playground at `/altair`. The schema
as the gateway sees it: `{ _service { sdl } }`. Health for the platform:
`HealthModule` checks in `app.module.ts`.
