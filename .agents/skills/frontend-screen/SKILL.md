---
name: frontend-screen
description: How to build a screen in apps/frontend - typed .graphql documents read through ApiProvider (watch / watchAll / watchEach kept live by the cache, read* one-shot, write, listen), one request per page, a store per feature, @rhtml/component with State / Render / Providers and Reader actions, injected fields, the app shell, PATHS / PAGES and the route guards (SignedInGuard / AdminGuard: a guest goes to /sign-in?next=...), theme variables, lazy routes. USE BEFORE adding a page, component, route, form, document or provider, or when a component does not update, a service is undefined, or a query is "missing".
---

# Build a screen

Reference: `apps/frontend/src/app/todos/` (store + page - copy its shape for
your first page), `profile/` and `admin/` (tabs, `<dynamic-form>`), the shell
`shared/components/app-shell`. Texts: skill `i18n`. Look: skill `theming`.
Store: skill `frontend-store`. Framework surface: skills `rhtml`, `rxdi`.
Stack: Lit web components (`@rxdi/lit-html`, `@rhtml/component`), `@rxdi/core`
DI, `@rxdi/router`, Apollo through `@rxdi/graphql-client`, Parcel. Not React.

## The rules

1. **Typed GraphQL end to end.** The generated `@introspection` types
   (`IQuery`, `ITodo`, `IFormDefinition`...) are the only API types; an enum
   is read off its field (`ITodo['priority']`). Never a local interface that
   mirrors one, never a cast the types do not need.
2. **Apollo only, through `ApiProvider`** (`@core/providers`). Documents live
   in `core/providers/<domain>/{queries,mutations,subscriptions,fragments}/*.graphql`;
   code names the file, typed by `DocumentTypes`:
   `this.api.watch('activity.query.graphql', { limit: 20 })`,
   `this.api.write('set-todo-done.mutation.graphql', { id, done })`,
   `this.api.listen('notification-received.subscription.graphql')`. Never
   `fetch`. Fragments are global (`...TodoFragment`), no `#import`. Apollo's
   defaults (no `fetchPolicy` anywhere), never retried: a refusal shows at
   once.
   - **`watch` / `watchAll` / `watchEach`** for what a page shows: the cache
     answers, and it emits again when a live `changed` event (or a
     catch-up) made the cache read it again. Never completes:
     `combineLatest`, never `forkJoin`.
   - **`read` / `readAll` / `readEach`**: one-shot, for what does not change
     under the page (`me`, a form definition).
   - A kind the page shows must be told by the API (`LiveChanges.tell`) and
     listed in `LIVE_FIELDS` (skill `subscriptions`, "A new kind").
3. **One request per page.** One small document per field; a page that needs
   several sends them as one:
   `this.api.watchAll('todos', [{ query: 'todos.query.graphql' }, { query: 'form.query.graphql', variables: { name: 'todo' } }])`
   (`core/graphql/combine-queries.ts` merges them; fields come back under
   their real names).
4. **One store per feature** (`<feature>/store/`). Components keep no state
   and make no request; effects call the API (skill `frontend-store`).
5. **Everything is an Observable.** No `getState()`, no `subscribe` in a
   constructor, no `window.x = state`.
6. **Components are `@rhtml/component`** (`todos-page.component.ts`):

   ```ts
   type Deps = [TodosStore, AppStore];
   @Component<Model, Deps, TodosPageComponent>({
     Settings: { selector: 'todos-page', styles: [theme, css`...`] },
     Providers: DefineDependencies(TodosStore, AppStore)(Container),
     State(this: TodosPageComponent, [store, app]) {
       store.dispatch(enterTodos());                  // "the page opened"
       return app.withContext(store.select((s) => s)); // + lang + context
     },
     Render: ([store]) =>
       function (this: TodosPageComponent, s: Model) {
         const act = (a: TodosAction) => () => this.act(a)([store]);
         return html`<app-shell protected>...
           <button data-testid="todos-new" @click=${act(openForm('new'))}>...</button>
         </app-shell>`;
       },
   })
   export class TodosPageComponent extends LitElement {
     act(action: TodosAction): Reader<[TodosStore], void> {
       return ([store]) => store.dispatch(action);
     }
   }
   ```
   Never a plain `LitElement` with `requestUpdate()`.
7. **Dependencies are injected fields** in services and effects:
   `@Inject(ApiProvider) private api!: ApiProvider;` - `Container.get` only in
   bootstrap code.
8. **The edge reads the world, not the reducer:** "today", `navigator`,
   `localStorage` are read in `State` / an effect (`today` in the todos page).

## Component gotchas

- `State` runs once and returns a stream. Never read a mutable component
  field inside it: local UI state is a `BehaviorSubject` the component
  returns from `State` (`sign-in.component.ts` `state$`).
- Pure UI children: data in through `@property()`, changes out as
  `CustomEvent`s (`bubbles`, `composed`), no services (`<dynamic-form>`:
  `field-change`, `form-submit`).
- A method name must not clash with `HTMLElement` (`remove`, `focus`,
  `click`...): TypeScript refuses it.
- `@Inject` fields are prototype getters: `tsconfig` keeps
  `useDefineForClassFields: false` (root `tsconfig.json` too - Parcel reads
  THAT one for decorators).

## Layout, sign-in, who is here

- **A page that needs a person gets a guard on its route** (`app.module.ts`):
  `canActivate: SignedInGuard` (anyone signed in) or a role's
  (`AdminGuard`). The guard starts the session, waits until the app knows
  who is here (the token is ready) and only then opens the page - so its
  `enterX` effects never wait for the token themselves (no wrapper in any
  effect). A guest goes to `/sign-in?next=<the address>` (the sign-in card;
  after sign-in back to `next`, an in-app path only); a wrong role goes
  home. A route with `children` matches as a prefix (`/` sees every
  address): the guard checks only its own pages (`isCurrent`).
- Wrap a page in `<app-shell protected>`: only the fallback for a sign-out
  while on the page (the sign-in card in place). Without `protected` the
  slot is shown as is (`welcome-page`, public).
- Who is signed in: `app.withContext(...)` gives `s.context` (`UserContext`:
  `userId`, `name`, `email`, `emailVerified`, `isAdmin`) and `s.lang`;
  effects use `this.app.user$` + `api.watch*`.
- Styles: `theme` (`@shared/styles`) first, then the component's `css`. Only
  `var(--x)` for colours; check phone width (the e2e `phone` project).
- `data-testid` on everything a test needs (`<feature>-<thing>`); keep them
  when restyling.

## A new route

Routing is @rxdi/router - never `history.pushState` / `location.href`.

1. `PATHS` + an entry in `PAGES` (`core/navigation/pages.ts`: path, `key`
   (a `nav.*` dictionary key), `icon`, `access: 'all' | 'admin'`, `nav`).
2. Folder `src/app/<feature>/` with `<feature>.module.ts`
   (`RouterModule.forChild([{ path: '/', component: '<feature>-page' }])`)
   importing its page component file (`todos/todos.module.ts`).
3. `app.module.ts`: `{ path: PATHS.x, children: () => import('./x/x.module') }`,
   + `canActivate: SignedInGuard` (or `AdminGuard` for an admin page). A
   single public component: `component` + `action: () => import(...)`, no
   guard (`/welcome`, `/sign-in`).
4. `apps/frontend/eslint.config.mjs`: add `'app/<feature>'` to `features`.
5. Its texts in `core/i18n/dict/<feature>.ts`, merged in `i18n.ts`.

Links are plain `<a href=${PATHS.x}>`; from code `@Router() private router!:
Router` then `this.router.go(path)` (from a guard: the static `Outlet.go` -
the outlet may not exist yet on a first load; `commands.redirect` drops a
query string); a route's `:id` is `@RouteParams() params`.
Where files go and how they import: skill `code-structure`.

## After changes

- New / changed `.graphql` file or API schema: `npm run introspect` (API on
  :9000), `npm run build:shared`, then restart Parcel. After a merge Nx may
  replay `introspect` from its cache (a new query missing from
  `@introspection/documents.ts`):
  `npx nx run-many -t introspect --parallel=1 --skip-nx-cache`. The API on
  another port: `introspectionEndpoint` is in THREE files
  (`gapi-cli.conf.yml`, `apps/api/` and `apps/frontend/`) - change all
  three, and put them back.
- "Cannot find module" / a stale query in the browser: `npx nx clean frontend`
  and start again.
- `npx nx run-many -t lint typecheck test -p frontend` and
  `npm run e2e:frontend` (skill `e2e-tests`).
