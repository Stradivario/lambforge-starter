# 3. Frontend (`apps/frontend`)

```
src/index.html, main.ts          Parcel entry, Bootstrap(AppModule), the service worker
src/manifest.webmanifest         the PWA
src/service-worker.ts            offline page, push
src/app/environment.ts           build-time + run-time settings (GRAPH_URL, APP_NAME...)
src/app/app.module.ts            THE route table (lazy features, guards)
src/app/@introspection/          GENERATED types + documents
src/app/core/core.module.ts      the Apollo client (token + x-lang per request, fresh token per socket)
src/app/core/app/                the app store: session, language, theme, inbox, the live `changed` stream; user$, withContext()
src/app/core/base/               BaseGraphqlService (typed transport, retry)
src/app/core/graphql/            combineQueries - one request per page
src/app/core/providers/          ApiProvider (read* / watch* / write / listen, live-cache.ts) + <domain>/{queries,mutations,subscriptions,fragments}/*.graphql
src/app/core/auth/ session/      Firebase (lazy chunk) and SessionService
src/app/core/navigation/         PATHS / PAGES, SignedInGuard / AdminGuard, signInPath
src/app/core/i18n/ theme/ forms/ pwa/ helpers/ operators/
src/app/shared/components/       app-shell, sign-in, dynamic-form
src/app/shared/styles/ icons/    the building blocks of a page, the logo
src/app/todos/ notifications/ profile/ admin/ welcome/ sign-in/ not-found/   features = routes
e2e/  e2e-live/                  Playwright (mocked API / live API)
```

## Pages

| Path | Feature | Who |
|---|---|---|
| `/` | todos (the example) | `SignedInGuard`: signed in |
| `/notifications` | the inbox | `SignedInGuard` |
| `/profile` | push on this device, e-mail / push per category, devices, install, own activity | `SignedInGuard` |
| `/admin` | overview, people, the outbox, activity, announce | `AdminGuard`: platform admins |
| `/sign-in?next=<path>` | the sign-in card; signed in -> `next` (an in-app path only) | everyone |
| `/welcome` | public page | everyone |

`PATHS` / `PAGES` (`core/navigation/pages.ts`) are written once; the route
table, the sidebar and the guards read them. A page that needs a person has
a guard on its route: it starts the session, waits until the app knows who
is here (the token is ready) and only then opens the page - so the page's
effects never wait for the token themselves; a guest goes to
`/sign-in?next=<the address>`, a wrong role home. `<app-shell protected>`
stays as the fallback for a sign-out while on the page. The shell also
holds the sidebar, the language switch, the bell and the user menu (theme,
profile, admin, sign out).

## Components

Real web components with shadow DOM. Two styles:

- **Data-driven** (`@rhtml/component`): `State` returns an Observable (the
  view model), `Render` draws it, `Providers` lists the services, events call
  Reader methods that receive those services. Pages and anything with data.
- **Pure UI** (`@rxdi/lit-html` `Component`): `@property()` in, events out,
  no services (`not-found.component.ts`, `<dynamic-form>`).

`State` is called once; the renderer subscribes for the life of the element.
Services are injected as fields (`@Inject(X) private x!: X`), never through
the constructor.

## The store loop

```
 component ── dispatch(action) ──► reducer ──► state$ ── select(model) ──► Render
                    │                                         ▲
                    └──────► effects (API, router, timers) ───┘  dispatch results
```

One store per feature (`todos/store`: actions, reducer, effects, state,
store), on `@rxdi/redux-store` 7, typed: `createStore<State, AnyAction>`,
`ofType(creator)` narrows the action, `createEffect<State>()` types
`action$` / `state$`, `{ dispatch: false }` for an effect that emits nothing
to dispatch. Effects are the thunks - every async flow, chaining, and
"two clicks" confirmations - and must be listed in the store's
`createEpicRegistry`. An effect sees the state BEFORE its action. Skill
`frontend-store`.

## The app store (`core/app`)

Features do not copy the session; they ask the app store:

- `app.user$` - the signed-in person (emits when someone is, and when the
  person changes);
- `app.withContext(model$)` - a view model + the language + who is signed in.

## Data

- Documents are `.graphql` files under `core/providers/<domain>/`;
  `npm run introspect` generates the types and the `DOCUMENTS` map. Code
  names a document by file name.
- `ApiProvider.watch / watchAll / watchEach` - what a page shows: Apollo
  `watchQuery` with Apollo's defaults (no `fetchPolicy` anywhere). It emits
  from the cache, and again when the cache changes under it; never
  completes (`combineLatest`, never `forkJoin`). `read / readAll / readEach`
  are one-shot, for what does not change under the page (`me`, a form).
  `*All` merges several queries into ONE request per page (the todos list +
  the `todo` form); no retry (errors show at once).
- **Live by the cache.** The API tells "this kind, these ids changed"
  (`changed`); `AppEffects` calls `api.forget(change)`
  (`core/providers/api/live-cache.ts`: the object's fields cleared, a
  deleted one evicted, the kind's list fields in `LIVE_FIELDS` evicted) and
  the queries on screen read again by themselves. After a lost socket, a tab
  back in front or the device online: `api.refreshOpen()` reads again what
  is on screen (`docs/features/subscriptions.md`).
- `ApiProvider.listen(<subscription document>)` - over the WebSocket
  (`GRAPH_WS_URL`), opened with the first subscription. Every connect sends a
  fresh token (`connectionParams` in `core.module.ts`).
- A GraphQL error surfaces as the sentence the API wrote for the user
  (`messageOf(e)` in `core/helpers`); effects put it in the state.

## Session

`SessionService` (`core/session`): Firebase restores the session -> the API
answers `me` -> the role drives the UI. Firebase is a lazy chunk
(`import('@core/auth/platform-auth')`) that a guest's first paint does not
need. Sign-in: Google or e-mail + password, with two-step verification.

## Look

Themes are CSS-variable sets on `<html data-theme>` (`core/theme`);
components use only `var(--x)`. Shadow DOM means global CSS does not reach
inside a component - shared rules (`.btn`, `.card`, `.field`) live in
`shared/styles`. Branding is configuration (`APP_NAME`, `APP_THEME`...,
`docs/features/theming.md`).

## Build

`npx nx start frontend` (Parcel dev server into `.dev-dist/`),
`npx nx build frontend` -> `dist/` with content-hashed files and an empty
`lambforge-config.json`. Parcel inlines `process.env.X` at build time
(`environment.ts`), reads `paths` from the app's `tsconfig.json` and the
decorator settings from the ROOT `tsconfig.json`.
