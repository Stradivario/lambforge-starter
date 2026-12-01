# 3. Frontend (`apps/frontend`)

```
src/index.html, main.ts          Parcel entry, Bootstrap(AppModule)
src/app/environment.ts           build-time settings (GRAPH_URL...)
src/app/app.module.ts            the routes
src/app/@introspection/          GENERATED types + documents
src/app/core/core.module.ts      the Apollo client
src/app/core/base/               BaseGraphqlService (typed transport, retry)
src/app/core/providers/          ApiProvider, ViewerProvider + <domain>/*.graphql
src/app/core/auth/               token source; platform-auth.ts = lazy Firebase
src/app/core/session/            SessionService: viewer$
src/app/shared/styles/           theme (CSS variables)
src/app/shared/components/       app-shell, sign-in
src/app/home/  notes/  not-found/   features = routes
e2e/                             Playwright
```

## Components

Real web components with shadow DOM. Two styles:

- **Data-driven** (`@rhtml/component`): `State` returns an Observable (the
  view model), `Render` draws it, `Providers` lists the services, events call
  Reader methods that receive those services. Pages and anything with data.
- **Pure UI** (`@rxdi/lit-html` `Component`): `@property()` in, events out,
  no services (`not-found.component.ts`).

`State` is called once; the renderer subscribes for the life of the element
and unsubscribes when it leaves - no subscription bookkeeping in components.

## The store loop

```
 component ── dispatch(action) ──► reducer ──► state$ ── select(model) ──► Render
                    │                                         ▲
                    └──────► effects (API, router, timers) ───┘  dispatch results
```

One store per feature (`notes/store`). Reducers are pure; effects do all
I/O and are listed in the store's `createEpicRegistry`. Worked example and
rules: skill `frontend-store`.

## Data

- Documents are `.graphql` files next to their domain under
  `core/providers/<domain>/`; `npm run introspect` generates the types and
  the `DOCUMENTS` map. Code names a document by file name.
- `ApiProvider.listen` is a subscription document over the WebSocket
  (`GRAPH_WS_URL`); `resetSocket()` closes it when the viewer changes.
- `ApiProvider.read / readAll / write` are the only calls: `no-cache`, no
  retry (errors show at once). `readAll` merges several small documents into
  one request per page.
- A GraphQL error surfaces as `error.graphQLErrors[0].message` - the sentence
  the API wrote for the user; effects put it in the state.

## Session

`SessionService.viewer$`: Firebase restores the session -> the API answers
`viewer` -> the role drives the UI. It emits only after the first answer.
`signedIn$` is what effects wait on before loading private data. Firebase is
a lazy chunk (`import('@core/auth/platform-auth')`), about 120 kB that the
landing page never downloads until the session check runs.

## Look

`theme` (`shared/styles/theme.ts`) defines CSS variables on `:host` for light
and dark; components use only `var(--x)`. Shadow DOM means global CSS does
not reach inside a component - shared rules (`.btn`, `.card`, `.field`) live
in `theme`.

## Build

`npx nx start frontend` (Parcel dev server, HMR), `npx nx build frontend` ->
`dist/` with content-hashed files. Parcel inlines `process.env.X` at build
time (`environment.ts`) and reads `paths` from the app's `tsconfig.json`; it
reads decorator settings from the ROOT `tsconfig.json`.
