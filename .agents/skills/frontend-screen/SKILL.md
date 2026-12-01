---
name: frontend-screen
description: How to build a screen in apps/frontend - typed .graphql documents read through ApiProvider, one request per page (combineQueries), a store per feature, @rhtml/component with State / Render / Providers and Reader actions, injected fields, the app shell and sign-in gate, theme variables, lazy routes. USE BEFORE adding a page, component, route, form, document or provider, or when a component does not update, a service is undefined, or a query is "missing".
---

# Build a screen

Reference: `apps/frontend/src/app/notes/` (page + store) and
`shared/components/app-shell`. Framework surface: skills `rhtml`, `rxdi`.
Stack: Lit web components (`@rxdi/lit-html`, `@rhtml/component`), `@rxdi/core`
DI, `@rxdi/router`, Apollo through `@rxdi/graphql-client`, Parcel. Not React.

## The rules (each one was paid for)

1. **Typed GraphQL end to end.** The generated `@introspection` types
   (`IQuery`, `INote`...) are the only API types. Never a local interface
   that mirrors one, never a cast the types do not need.
2. **Apollo only, through providers.** Documents live in
   `core/providers/<domain>/{queries,mutations,subscriptions,fragments}/*.graphql`; code
   names the file: `this.api.read('notes.query.graphql')`,
   `this.api.write('create-note.mutation.graphql', { input })`,
   `this.api.listen('note-events.subscription.graphql')`. Never `fetch`.
   Fragments are global (`...NoteFragment`), no `#import`.
3. **One request per page.** One small document per field; a page that needs
   several sends them as one: `this.api.readAll('dashboard', [{ query: 'a.query.graphql' }, ...])`.
4. **One store per feature** (`<feature>/store/`, skill `frontend-store`).
   Components keep no state of their own and make no request.
5. **Everything is an Observable.** No `getState()`, no `subscribe` in a
   constructor, no `window.x = state`.
6. **Components are `@rhtml/component`:**

   ```ts
   @Component<Model, Deps, MyPage>({
     Settings: { selector: 'my-page', styles: [theme, css`...`] },
     Providers: DefineDependencies(MyStore)(Container),
     State(this: MyPage, [store]) {
       store.dispatch(enterMyPage());          // "the page opened"
       return store.select((s) => s);          // the view model
     },
     Render: ([store]) =>
       function (this: MyPage, s: Model) {
         return html`<app-shell protected>...
           <button @click=${() => this.save()([store])}>Save</button>
         </app-shell>`;
       },
   })
   export class MyPage extends LitElement {
     save(): Reader<Deps, void> {
       return ([store]) => store.dispatch(saveThing());
     }
   }
   ```
   Never a plain `LitElement` with `requestUpdate()`.
7. **Dependencies are injected fields** in services and effects:
   `@Inject(ApiProvider) private api!: ApiProvider;` - `Container.get` is for
   bootstrap code only.
8. **Effects are named after the API they call**; two-step confirms are UI
   (`arm(key)`, then the real action).

## Component gotchas

- `State` runs once and returns a stream. Never read a mutable component
  field inside it: local UI state is a `BehaviorSubject` the component
  returns from `State` (`sign-in.component.ts`).
- Pure UI children: data in through `@property()`, changes out as
  `CustomEvent`s (`bubbles`, `composed`), no services.
- A method name must not clash with `HTMLElement` (`remove`, `focus`,
  `click`...): TypeScript refuses it.
- `@Inject` fields are prototype getters: `tsconfig` keeps
  `useDefineForClassFields: false` (root `tsconfig.json` too - Parcel reads
  THAT one for decorators).

## Layout, sign-in, look

- Wrap a page in `<app-shell>`; `<app-shell protected>` shows the sign-in card
  to guests. Who the user is: `SessionService.viewer$` (`@core/session`).
- Styles: `theme` (`@shared/styles`) first, then the component's `css`. Only
  `var(--x)` for colours; check phone width (the e2e `phone` project).
- `data-testid` on everything a test needs; keep them when restyling.

## A new route

1. Folder `src/app/<feature>/` with `<feature>.module.ts`
   (`RouterModule.forChild`) importing its page component file.
2. `app.module.ts`: `{ path: '/x', children: () => import('./x/x.module') }`.
3. `eslint.config.mjs`: add the folder to `features`.
4. Nav link in `shared/components/app-shell`.

Where files go and how they import: skill `code-structure`.

## After changes

- New / changed `.graphql` file or API schema: `npm run introspect` (API on
  :9000), then restart Parcel.
- "Cannot find module" / a stale query in the browser: `npx nx clean frontend`
  and start again.
- `npx nx run-many -t lint typecheck test -p frontend` and
  `npm run e2e:frontend`.
