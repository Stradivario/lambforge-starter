---
name: e2e-tests
description: Write, run and debug the Playwright browser e2e suites of apps/frontend - e2e/ (a real dev server and browser, GraphQL AND the WebSocket mocked per test by e2e/support/graphql-mock.ts, desktop + phone projects, exact payloads via callsOf, state.push / refuseSockets / socketInits) and e2e-live/ (the real API bundle, signed tokens). USE WHEN adding or changing UI behaviour, when a browser spec fails or flakes, or when asked to test something in the browser.
---

# Browser e2e (Playwright)

Doc: `docs/features/e2e.md`. Config: `apps/frontend/playwright.config.ts`
(mocked) and `playwright.live.config.ts` (live). Specs: `e2e/{todos,
notifications,profile,admin,shell}.spec.ts`.

```bash
npm run e2e:frontend                                       # all, desktop + phone
npx nx e2e frontend -- todos.spec.ts --project=desktop     # one file
npx nx e2e frontend -- -g "two clicks"                     # one test
E2E_PORT=1250 npm run e2e:frontend                         # :1240 is taken by something else
npm run e2e:live                                           # the live suite (below)
```

Playwright starts Parcel itself on :1240 with its OWN output and cache
(`.e2e-dist`, `.parcel-cache-e2e`) - never :1234 / `.dev-dist` / the root
`.parcel-cache` of the developer's `npm start`. It REUSES whatever answers
on the port - something else on :1240 means testing the wrong app: set
`E2E_PORT`. `E2E_BASE_URL=https://...` runs against a
deployed site (no web server; only anonymous specs make sense).

## The mock (`e2e/support/graphql-mock.ts`)

```ts
const state = makeMockState({ todos: [todo({ id: 't1', title: 'Renew the domain' })] });
await installGraphQLMock(page, state);          // before goto
await page.goto('/');
await page.getByTestId('todos-toggle').first().click();
await expect.poll(() => callsOf(state, 'SetTodoDone').length).toBe(1);
expect(callsOf(state, 'SetTodoDone')[0].variables).toEqual({ id: 't1', done: true });
```

- Resolvers by ROOT FIELD in `e2e/support/mocks/<domain>.ts`
  (`account.ts`: me, viewer, form, activity, admin*; `todos.ts`;
  `notifications.ts`), so a single document and a `watchAll` / `readAll` combined one
  work alike. A field without a resolver FAILS the request (`e2e mock: no
  resolver for "<field>"`) - it never reaches a real API.
- Data from the factories in `mocks/factories.ts` (`me()`, `me('ADMIN')`,
  `GUEST`, `todo()`, `notification()`, `notificationSettings()`,
  `adminUser()`, `adminEvent()`, `formDefinition(name)` - the shared form
  definition, as the API serves it). Typed by the generated types, every
  field + `__typename`, or Apollo drops the result ("Missing field").
- `MockState` (`mocks/state.ts`): the data, plus
  - `calls` (every mutation) / `callsOf(state, 'CreateTodo')`, `operations`
    (every operation name, queries too), `langs` (each request's `x-lang`);
  - `fail: { CreateTodo: 'message' }` - operation OR root field name: the
    API refuses with that message;
  - the socket: `subscriptions` (open ones by operation name),
    `state.push('NotificationReceived', notificationEvent(notification({...})))`
    delivers an event as the server would;
    `state.changed(kind, action, ids)` pushes a live change (`Changed`:
    "Todo t9 CREATED") - what the API's `LiveChanges.tell` does. A mutation
    resolver calls it for what it changed, as the real service does
    (`mocks/todos.ts`, `mocks/notifications.ts`); "another device" = change
    the state, then `state.changed(...)`: the page reads it again through
    its `watch` (`todos.spec.ts`, the activity in `profile.spec.ts`);
    `refuseSockets: 1` refuses the next connect like an expired token; `socketInits` (each
    `connection_init` payload: token, `x-lang`) and `socketInitAt`
    (`operations.length` at each connect - "what was read after the
    reconnect": `state.operations.slice(state.socketInitAt[1])`).
- New API field: a resolver in its `mocks/<domain>.ts`; new type: a factory;
  new data: a `MockState` field + its default in `makeMockState`; a new
  kind that changes live: its mutation resolvers call `state.changed(...)`.

## Rules that save hours

- Assert the exact payload (`callsOf`), and that nothing was sent when the
  shared rules refuse (`expect(callsOf(state, 'CreateTodo')).toEqual([])`).
- Wait with `expect.poll` / web-first assertions, never `waitForTimeout`;
  wait for `state.subscriptions` to contain the operation before `push`.
- Drive through `data-testid`; Playwright pierces open shadow roots.
  Form fields are `<prefix>-<field>`, errors `<prefix>-error-<field>`.
- Language: `page.addInitScript(() => localStorage.setItem('lang', 'en'))`.
- Dates: `page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'))` before
  `goto`. Timers still run, but `Date.now` stands still: `debounceTime`
  never fires (use `auditTime` in the app); and with a fixed clock (or the
  API's `FIXED_TODAY`) every timestamp is equal - never assert an order by time.
- Roles: `me: me('ADMIN')`, a guest `me: GUEST`: a guarded page sends a
  guest to `/sign-in?next=...` (`expect(page).toHaveURL(/\/sign-in\?next=/)`),
  a USER on `/admin` goes home (`shell.spec.ts`).
- The cache answers a second visit: a page re-opened in the same test does
  NOT ask again (`watch`, cache-first) - assert a re-read through a live
  change (`state.changed`) or a catch-up, not through navigation.
- `trackErrors(page)` before `goto`, `expect(errors).toEqual([])` at the end.
- The mock allows every header: a header the REAL API's CORS refuses passes
  here - a new request header needs every API app's `src/config.ts`
  (`apps/*/src/config.ts`) and the
  preflight case of `apps/api/e2e/auth.e2e-spec.ts`.
- Every spec runs at phone width too (`phone` = Pixel 7): fix the overflow,
  do not skip the project.

## The live suite (`e2e-live/`)

`npm run e2e:live` builds the API bundles, then `global-setup.ts` starts a
stand-in token service (signs ID tokens like Firebase; its JWKS replaces
Google's) and the BUILT `apps/api/dist/local.js` (every app's module, memory data
and pub/sub, `PLATFORM_ADMIN_EMAIL=root@example.com`). No mock: permissions,
ownership and the rules are the real ones. `support/people.ts`: `signIn(browser,
uid, { name, email, verified, push, lang })` gives a person with a page and `graphql(...)`,
`open(person, path)`, `unique()`. Serial, one worker;
each test makes its own people (`admin.spec.ts`, `push.spec.ts` - real web
push through a stand-in push service and the service worker).

## Failures

- Trace: `npx playwright show-trace apps/frontend/test-results/<test>/trace.zip`.
- `Executable doesn't exist`: `npx playwright install chromium`.
- Blank page / "Cannot find module" after adding files: `npx nx clean frontend`.
- A test sees an old page: another dev server holds the port (`E2E_PORT`).
- Real sign-in is not driven in `e2e/`: the person comes from the mocked
  `me` / `viewer`.
