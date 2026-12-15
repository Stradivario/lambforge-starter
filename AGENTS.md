# Lambforge starter - agent & teammate guide (start here)

A **generic starter for modern apps on Lambforge**: sign-in, a GraphQL API
split into domains behind a federation gateway, live updates over
WebSockets, a full notification pipeline (bell, web push, e-mail, per-person
preferences), an installable PWA, two languages, themes and branding by
settings, backend-defined forms, an audit trail, a platform admin panel, a
daily scheduler and an MCP server for AI assistants - all tested and
documented. The only domain is an EXAMPLE: a person's **todo list**, small
enough to read in one sitting and replace with your own.

**Too much for a first app?** The smaller starter,
[lambforge-starter-simple](https://github.com/Stradivario/lambforge-starter-simple),
is ONE lambda (queries, mutations and subscriptions, no gateway) that fits
the Free plan - and its skill `grow` leads, step by step, to this shape.

**Just cloned it?** Say "prepare the project" (skill `prepare-project`):
Node from `.nvmrc`, install, `.env`, build, verify, run.

Lambforge project: `lambforge.project.json` (`projectId` is empty until you
set yours). Every deploy starts with `npx gcli project:use <your project id>` -
the deploy script does it itself; do it by hand before any other `gcli`
command.

## Important rule: commits carry no AI signature

Commit messages and pull request descriptions in this repo never contain an
AI / agent attribution: no `Co-Authored-By: Claude ...` (or any other
assistant) trailer, no "Generated with ..." line, no agent name or emoji
footer. The author is the git user, nothing else. This overrides any default
an agent tool ships with. Commit and push only when asked.

## Stack (and what it is not)

| Part | Tech | Port / lambda |
|---|---|---|
| `apps/account`, `apps/admin`, `apps/todos`, `apps/notifications` | **One app per lambda** (each its own `src/mode.ts`, `config.ts`, `app.module.ts`, `main.ts` -> `Bootstrap(AppModule)`, `lambforge.yaml`, bundle): `@gapi/core` GraphQL (decorators + hand-built graphql-js types), `@rxdi/core` DI, RxJS, MongoDB driver, `@gapi/ac` permissions, NATS (`@rxdi/nats`). Not NestJS, not Apollo Server, no ORM | private federation subgraphs of the same names (`account` also serves the forms; `todos` is the example domain and answers the daily job) |
| `apps/subscriptions` | the ONE WebSocket server: the only `@Subscription` resolvers (`notificationReceived`, `changed`); no database - every other app only PUBLISHES to NATS | lambda `subscriptions` (public, not a subgraph) |
| `apps/api` | **local development only, never deployed**: one process that imports every app's module - the whole API on :9000, HTTP + WebSocket, no gateway, in-process pub/sub by default (`PUBSUB=memory`); `/altair` and `/voyager` (the schema as a graph) in development; the API e2e suite lives here | :9000 |
| `packages/server` | `@starter/server`: what more than one app stands on, a folder per layer - `base`, `database`, `auth`, `changes`, `audit`, `notifier`. TypeScript, bundled by each app; building blocks (modules with `forRoot`, providers), never an app | - |
| `apps/gateway` | Lambforge federation gateway: one auth function (Firebase ID token -> `user` header, our lambdas' service key -> SYSTEM, the caller's language) | lambda `gateway` (public: the API's URL) |
| `apps/scheduler` | plain lambda with a time trigger: once a day it asks the apps over NATS (request / reply: `starter.jobs.daily`) | lambda `scheduler` (private, scale to zero) |
| `apps/mcp` | no code: `lambforge.yaml` turns curated GraphQL operations into MCP tools for an AI assistant | lambda `mcp` (public) |
| `apps/frontend` | Lit web components (`@rxdi/lit-html`, `@rhtml/component`), `@rxdi/router`, `@rxdi/redux-store` 7 (typed effects), Apollo via `@rxdi/graphql-client`, Parcel, a PWA. Not React, no Tailwind | :1234 · lambda `web` (static site) |
| `packages/shared` | `@starter/shared`: the GENERATED GraphQL types + the pure rules both sides run (forms, notification texts, BG/EN messages, dates, the todo rules) | - |
| Tooling | Nx 22 (npm workspaces), TypeScript, ESLint 9 + Prettier, Jest, Playwright, `gcli` | - |

Browser -> gateway (verifies the token) -> the app's subgraph
(`context.user`, permission maps, then the owner check in the service) ->
MongoDB. Live: whoever notifies publishes to NATS, the public
`subscriptions` lambda delivers to the browser's socket. Locally there is no
gateway: `apps/api` serves every app's module in ONE process over HTTP and
WebSocket.

## What is in the box

| Layer (`packages/server`) / app | What it is | Doc |
|---|---|---|
| `base` | `ENVIRONMENT` (`constants.ts`), the context types, the errors | `docs/handbook/02-api.md` |
| `database` | connection module + `Stores` (one contract over MongoDB and memory), replica-set reconnect | `docs/features/connection-modules.md` |
| `auth` | Firebase tokens, roles GUEST/USER/ADMIN/SYSTEM, default-deny permission maps, the audit map, the socket's auth | `docs/features/platform-auth.md` |
| `changes` | `LiveChanges.tell(people, { kind, action, ids })`: "this changed, by id" to everyone who sees it (the `changed` subscription; the browser forgets it in its Apollo cache and the page reads it again); `ChangesModule` comes with `AuditModule` | `docs/features/subscriptions.md` |
| `audit` | who changed what (`AuditLog`; tells `Activity` CREATED) | `docs/features/account.md` |
| `notifier` | the notification pipeline: outbox, NATS, dispatcher, bell / e-mail / push, preferences, the `Notification` type | `docs/features/notifications.md` |
| `apps/account` | `me` (records the account), own activity, forms | `docs/features/account.md` |
| `apps/admin` | the platform admin panel | `docs/features/admin.md` |
| `apps/todos` | **the example domain**: CRUD with a backend-defined form, live on every device, the daily reminder | `docs/features/todos.md` |
| `apps/notifications` | the inbox, the settings, push devices; the outbox listener | `docs/features/notifications.md` |
| `apps/subscriptions` | the live stream (`notificationReceived`, `changed`) | `docs/features/subscriptions.md` |
| frontend | shell, sign-in (+ two-step), themes, languages, PWA, profile, inbox, admin, todos | `docs/features/README.md` |

Not in the box, as recipes: multi-tenancy (skill `multi-tenancy`), a new
domain = a new app (`add-feature`, `new-app`, `federation-gateway`), a webhook
(`plain-lambda-function`), a scheduled job (`cron-function`).

## Principles

- **RxJS first - no `async` / `await`.** Every async flow is an Observable: `defer` / `from` around
  promise APIs, `switchMap` / `mergeMap` / `concatMap` to chain, `forkJoin`
  for parallel work, `catchError` for the failure branch. A Promise only at a
  boundary that demands one (a lambda's default export, a framework hook, a
  test) via `firstValueFrom` at the very end. Resolvers and services return
  the Observable.
- **The generated introspection is the only API contract.** Never hand-write
  a type that mirrors a GraphQL type; never a JSON string or `JSON` scalar.
- **Default deny.** A resolver missing from the permission maps is refused
  for everyone. The owner comes from `context.user`, never from an argument,
  and every query carries it (`userId: user.id`).
- **One app = one lambda, in the framework's own shape.** `src/mode.ts`
  (the app's flags, imported first), `src/config.ts` (`LambforgeConfig`),
  `src/app.module.ts` (`@Module`: `CoreModule.forRoot(LambforgeConfig)`,
  the connections, the layers' modules, its domain), `src/main.ts`
  (`Bootstrap(AppModule)`), `src/index.ts` (its module(s) for the local
  `apps/api`). The same lines in several apps are accepted; no helper builds
  an app. The pod never has to be given a mode variable.
- **Apps never import each other.** What two apps need lives in a layer of
  `packages/server` - and only what more than one app uses goes there (a
  type two subgraphs serve is defined ONCE there).
- **Every change is audited.** A mutation records an `ACTIVITY_ACTIONS` code
  (`AuditLog`) or says why not (`auth/permissions/audit.ts` - a spec fails
  otherwise).
- **Forms are defined once.** `packages/shared/src/forms`: the API serves
  the definition (`form(name)`) and validates the input with the same
  `validateForm`; the page renders `<dynamic-form>`.
- **Two languages, one dictionary per side.** What the API says comes from
  `@starter/shared` messages in the caller's language (`x-lang`); the
  interface from `apps/frontend/src/app/core/i18n/dict`. Never a literal
  user-facing string in a service or a template.
- **Typed store.** One store per feature on `@rxdi/redux-store` 7:
  `ofType(...)` narrows, `createEffect<State>()` types `action$` / `state$`,
  effects are the thunks. No `any`.
- **Routing is @rxdi/router.** One route table, `PATHS` / `PAGES`, guards,
  `@Router()` - never `history.pushState`.
- **Look = theme variables.** Colours only from `var(--x)`; brand and theme
  are settings (`APP_NAME`, `APP_THEME`, `APP_PRIMARY`...), not code.
- **External connections are modules** (`forRoot` + lazy async factory): no
  connection = the app does not start.
- **Modules and features.** One entry point per module, relative imports
  inside, layers point down, apps and features never import each other -
  ESLint checks it.
- **Thin edges.** Controllers and components hold no logic: services and
  store effects do.
- **Docs with every change** (below).

## Two starters - keep them in step

This repo and [lambforge-starter-simple](https://github.com/Stradivario/lambforge-starter-simple)
share a lot of code: the tooling, the auth / database layers (here in
`packages/server`, there in `apps/api/src/app`), the forms engine, the
frontend core, the framework skills. `starter-sync.json` lists those files
("same" = the same path, "pairs" = another path there);
`npm run sync:check` compares them with the other starter checked out next
to this one (`../lambforge-starter-simple`; `--diff` shows the differences;
`npm run verify` only warns).

- A **generic** change (a fix in a shared layer, tooling, a skill that is not
  about the shape of the app) goes to BOTH starters in the same piece of
  work, with a changelog fragment in each.
- A change that belongs to ONE starter on purpose: take the file out of
  `starter-sync.json` (in both repos) and say why in the fragment.
- Not working on the starters themselves (an app made from one)? There is
  no sibling, the check says so and passes.

## Skills (`.agents/skills/`, mirrored at `.claude/skills`)

| Task | Skill |
|---|---|
| Just cloned: install, configure, run, verify | `prepare-project` |
| Start a product from this repo; replace the example; add another lambda / app | `new-app` |
| Add a feature end to end (API + types + frontend + tests) | `add-feature` |
| Workspaces / teams / organisations: members, roles, invitations, the tenant check | `multi-tenancy` |
| Tell people: a new notification type, push, e-mail, preferences, live delivery | `notifications` |
| Languages: messages of the API, dictionaries of the interface, a new language | `i18n` |
| Themes, branding by environment variables, the building blocks of a page | `theming` |
| The MCP server: tools for AI assistants, what an assistant may not do | `mcp-server` |
| Types, queries, mutations, errors, federation-safe schema | `graphql-conventions` |
| Who may call what: roles, permission maps, the owner check, two-step sign-in | `auth-permissions` |
| MongoDB, the document store, a new external connection, secrets | `data-access` |
| The gateway, a new app / subgraph | `federation-gateway`, `new-app` |
| Subscriptions, published events, an app's flags, NATS | `subscriptions` |
| A page, component, route, document, provider | `frontend-screen` |
| A data-entry form, a field, a validation rule (backend-defined forms) | `dynamic-forms` |
| Actions, reducers, effects (thunks), selectors - typed | `frontend-store` |
| Where a file goes, how it imports, ESLint boundaries | `code-structure` |
| Jest specs and the API e2e suite | `testing` |
| Playwright browser tests | `e2e-tests` |
| Build, deploy, CI, lambforge.yaml | `deploy` |
| A webhook / REST lambda; a scheduled job | `plain-lambda-function`, `cron-function` |
| Record a change | `changelog` |
| Framework references | `gapi`, `rxdi`, `rhtml` |
| Nx: explore, run tasks, generate, link packages | `nx-workspace`, `nx-run-tasks`, `nx-generate`, `link-workspace-packages`, `nx-plugins` |
| The Lambforge platform itself (gcli, yaml, MCP, secrets, clusters) | the user-scope `lambforge` skill + the Lambforge MCP server (`.mcp.json`) - install: skill `prepare-project`, step 5 |

## Commands

```bash
npm run setup                # Windows / macOS / Linux: Node check, npm install, apps/api/.env (if missing), builds shared, looks for NATS (--check, --skip-install)
#   by hand, the same:
npm install
cp apps/api/.env.example apps/api/.env   # PUBSUB=memory + PERSISTENCE=memory: nothing else to run
npm run build:shared         # the apps import packages/shared's dist/
npm run infra                # NATS on :4222 (docker) - only for PUBSUB=nats, the scheduler, the cross-lambda e2e cases
npm start                    # api :9000 (every app's module, + /altair, /voyager) and web :1234
npx nx start api             # the API alone

npm run lint                 # ESLint + Prettier + module boundaries (lint:fix to fix)
npm run typecheck
npm test                     # Jest unit specs (src/**/*.spec.ts)
npm run e2e:api              # Jest against the BUILT bundles: apps/api + each app's own (E2E_NATS_URI + E2E_MONGO_URI add the cross-lambda and daily-job cases)
npm run e2e:frontend         # Playwright, GraphQL mocked (starts Parcel itself; E2E_PORT=<port> if :1234 is taken)
npm run e2e:live             # Playwright against the real API bundle (memory data, signed tokens)
npm run verify               # lint + typecheck + test + e2e:api + changelog check (+ sync warning)
npm run sync:check           # the files shared with lambforge-starter-simple

npm run introspect           # apps/api on :9000 -> generated types + documents (after a merge: npx nx run-many -t introspect --parallel=1 --skip-nx-cache)
npx gcli validate            # every lambforge.yaml
npm run deploy               # every lambda -> Lambforge, after `npx gcli project:use` (skill deploy)
node tools/setup/rename.mjs <name> "<Display name>"   # make it your app
node scripts/changelog.mjs new <feature> "<summary>"
```

gcli is the repo's own devDependency (`@gapi/gcli`). Call it `npx gcli`
everywhere - scripts, Nx commands, CI, docs: npx takes `node_modules/.bin`
first. Not `npx @gapi/gcli` (a registry lookup on every call), not a bare
`gcli` (that may be a different global version).

Always run tasks through `nx` / the root scripts (`npx nx <target> <project>`,
projects: `api`, `account`, `admin`, `todos`, `notifications`,
`subscriptions`, `gateway`, `scheduler`, `mcp`, `frontend`, `shared`,
`@starter/server`), never
the underlying tool directly from the root.

## Every change

1. Touched `packages/shared`: `npm run build:shared`, restart the API and
   Parcel.
2. Touched the schema or a `.graphql` file: `npm run introspect` (API
   running), `npm run build:shared`, restart Parcel.
3. A new resolver: its permission entry, its owner check in the service, and
   (a mutation) its line in `auth/permissions/audit.ts`; a tool an assistant
   should have: `apps/mcp/lambforge.yaml`. A type served by two subgraphs
   must be identical in both - define it once in `@starter/server`
   (`composition.e2e-spec`). A new app: the checklist in skill `new-app`.
4. A new user-facing sentence: both languages (skill `i18n`).
5. Specs in the same change; `npm run verify`, and `npm run e2e:frontend`
   after UI changes.
6. A changelog fragment + the feature doc; the skill / this file when a
   pattern changed.

## Pitfalls (symptom first)

- An app exits at start with a NATS timeout -> `PUBSUB=nats` (or a
  `NATS_SERVER_URI`) but NATS is not running. The default
  (`apps/api/.env.example`) is `PUBSUB=memory`: the local `apps/api` is ONE
  process, live events go through the in-process pub/sub. NATS is needed
  only for `PUBSUB=nats`, the scheduler as its own process, and the
  cross-lambda / daily-job API e2e cases (`E2E_NATS_URI`): `npm run infra`
  (docker) or the `nats-server` binary (skill `prepare-project`).
- Live updates stop until a refresh / `[auth] rejected token: "exp"` in the
  `subscriptions` log -> a socket that re-sent an expired token: every
  connect must ask for a fresh one (`connectionParams` in `core/core.module.ts`;
  `docs/features/notifications.md`, Live).
- A page does not update after a change made elsewhere -> 1. the service
  does not tell the kind (`LiveChanges.tell` with everyone who sees it; a
  `changed` frame in the browser's WS tab); 2. the kind's list fields are
  missing from `LIVE_FIELDS` (`core/providers/api/live-cache.ts`: an edit
  shows, a new item does not); 3. the page reads with `api.read*` instead
  of `api.watch*`. A page that never finishes loading -> a `watch*` inside
  `forkJoin` (it never completes; use `combineLatest`). A count that jumps
  back after a change (the bell) -> the mutation's service does not tell
  the kind, so the `watch` re-emits its stale cached list.
  `docs/features/subscriptions.md`, skill `subscriptions`.
- Notifications wait until the daily job -> with NATS, a notice is delivered
  by the outbox listener of `apps/notifications`
  (`NOTIFICATION_DELIVERY=listener` in its `mode.ts`); that lambda must be
  running (skill `notifications`).
- An app exits at start with `ServiceNotFoundError: Service 'mailer'` -> the
  app uses the notifier but its `AppModule` lacks `NotifierModule.forRoot`.
- A type served by two subgraphs differs -> the gateway cannot compose:
  define it once in `@starter/server` (`apps/api/e2e/composition.e2e-spec.ts`).
- A daily-job e2e case is skipped -> no `E2E_NATS_URI` (`npm run infra`,
  then `E2E_NATS_URI=nats://localhost:4222 npm run e2e:api`).
- A new app is not found by import (`@starter/<app>`) -> `npm install` links
  the workspace.
- Sign-in hangs / `not primary and secondaryOk=false` in a lambda log -> a
  MongoDB replica set reached through one address; the API reconnects to the
  members itself, look for `[database] replica set` in the log
  (`docs/features/connection-modules.md`).
- `Sign in required` for a signed-in user -> the field is missing from
  `packages/server/src/auth/permissions/user.ts`; or (only on a direct
  visit / reload of the page) the page's route has no guard: a page that
  needs a person gets `canActivate: SignedInGuard` (a role's page its
  guard, `AdminGuard`) in `app.module.ts`. The guard waits until the token
  is ready and sends a guest to `/sign-in?next=<the address>`; effects
  never wait for the token themselves (skill `frontend-screen`).
- `audit.spec` fails -> a new mutation needs its line in
  `auth/permissions/audit.ts` (an action, or `{ none: 'why' }`).
- Sign-in fails for an account with two-step verification -> the sign-in
  card handles it (`secondFactors` in `core/auth/platform-auth.ts`); a host
  missing from the accounts project's authorized domains answers
  `auth/unauthorized-domain`.
- A deploy went to the wrong project -> `npx gcli project:use <your project id>`
  first; `npm run deploy` does it itself.
- Changed a value of the `environment` secret -> no redeploy: Lambforge
  restarts every lambda that mounts it. Check the log (`Preloaded N env vars`).
- The assistant does not see a new field -> redeploy `mcp` (it reads the
  schema at pod start).
- `'x' is a lazy provider ... must be lazy too` at API start -> a provider
  with `deps: [Database]` needs `lazy: true`.
- A permission map / store does not compile after adding a field -> stale
  introspection: `npm run introspect` + `npm run build:shared`.
- An effect's payload is `unknown` / the editor rejects `state$: State$` ->
  `ofType(...)` first, and `createEffect<State>()` instead of typing the
  parameter (skill `frontend-store`).
- An injected service is `undefined` in the frontend -> use
  `@Inject(X) private x!: X` (no constructor injection there), and keep
  `useDefineForClassFields: false`.
- Only the deployed site: `Cannot read properties of undefined` (an
  `undefined` import) in a lazy page, while `npm start` works -> Parcel's
  production build lost a name: a file that both imports names from a
  module AND `export *`s it. Keep every `index.ts` a pure barrel
  (re-exports only, the logic in its own file, as `forms/forms.ts`); the
  `web` build runs `scripts/check-bundle-exports.mjs` and fails on it.
- Parcel: `Expression expected` at a decorator -> the ROOT `tsconfig.json`
  lost `experimentalDecorators` (Parcel reads the tsconfig at the workspace
  root, where the lockfile is).
- Parcel serves a stale query / "Cannot find module" -> `npx nx clean frontend`,
  start again. The browser runs code you already changed -> stop Parcel,
  `rm -rf .parcel-cache apps/frontend/.dev-dist`, start again.
- Playwright tests the wrong app -> it reuses whatever runs on its port
  (1240; never 1234, the developer's `npm start`):
  `E2E_PORT=<free port> npm run e2e:frontend`.
- A browser test hangs on a debounce / an order -> `debounceTime` never
  fires under `page.clock.setFixedTime` (use `auditTime`); with `FIXED_TODAY`
  every timestamp is equal (never assert an order by time).
- Jest: `Must use import to load ES Module ... packages/shared/dist` -> the
  package is missing from the preset's source mapping (`tools/jest/preset.cjs`
  maps every `packages/*` with a `src/index.ts`).
- The editor marks every file with an ESLint error (`couldn't find an
  eslint.config`) while `npm run lint` is clean -> ESLint ran from the
  workspace root; `.vscode/settings.json` sets `eslint.workingDirectories`.
- `NX The workspace is out of sync` -> `npx nx sync` (tsconfig references).
- CI `npm ci` fails "Missing: @scope/pkg-<os>-<cpu> ... from lock file"
  while it works locally -> the lockfile lost the other platforms' optional
  packages, and your `~/.npmrc` (`legacy-peer-deps=true`) hides it. Check
  like CI: copy every `package.json` + the lockfile to an empty folder and
  run `npm_config_userconfig=/dev/null npm ci --ignore-scripts` there; add
  the missing entries, never regenerate the whole lockfile for it.
- Playwright `Executable doesn't exist` -> `npx playwright install chromium`.
- After a merge a page waits forever in the browser tests / a new query is
  missing from `@introspection/documents.ts` -> Nx replayed `introspect` from
  its cache: run it again with the API up,
  `npx nx run-many -t introspect --parallel=1 --skip-nx-cache`. The API on
  another port: `introspectionEndpoint` is in three `gapi-cli.conf.yml`
  (root, `apps/api`, `apps/frontend`) - change all three, then put them back.
- The first visit after a deploy shows the old site -> `index.html` must
  be revalidated: `indexCacheControl: 'no-cache'` in
  `apps/frontend/lambforge.yaml` (stale-while-revalidate served the old
  page and its old lazy chunks once).
- Everyone is a GUEST after a deploy -> skill `auth-permissions`, Debug.
- "This data graph is missing a valid configuration" -> a subgraph schema the
  gateway cannot compose (skill `federation-gateway`).
- A component method named like an `HTMLElement` member (`remove`) does not
  compile -> rename it.

## Documentation map

| You need... | Read |
|---|---|
| How the system is built, how to work on it | [`docs/handbook/`](docs/handbook/README.md) |
| A feature's current state (files, config, test, debug) | [`docs/features/`](docs/features/README.md) |
| A feature's history | `node scripts/changelog.mjs render --feature <slug>` |
| Human quick start | [`README.md`](README.md) |
| Claude Code config in this repo | [`.claude/README.md`](.claude/README.md) |

## Docs, skills and changelog - same change, every time

This repo is documentation-driven. With every change:

1. **Changelog fragment** - `node scripts/changelog.mjs new <feature> "<summary>"`
   -> what is now true + **Test** + **Debug** + **Verification** ->
   `node scripts/changelog.mjs check`. Never edit `docs/CHANGELOG.md`.
2. **Feature doc** - keep `docs/features/<feature>.md` true (a new feature =
   a new doc + a row in `docs/features/README.md`).
3. **Skills / AGENTS.md / handbook** - learned something non-obvious, or a
   workflow bit you? Update the owning skill or this file in the same change.
4. **The other starter** - a generic change goes there too ("Two starters").

# General Guidelines for working with Nx

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- Prefix nx commands with the workspace's package manager (e.g., `pnpm nx build`, `npm exec nx test`) - avoids using globally installed CLI
- You have access to the Nx MCP server and its tools, use them to help the user
- For Nx plugin best practices, check `node_modules/@nx/<plugin>/PLUGIN.md`. Not all plugins have this file - proceed without it if unavailable.
- NEVER guess CLI flags - always check nx_docs or `--help` first when unsure

## Scaffolding & Generators

- For scaffolding tasks (creating apps, libs, project structure, setup), ALWAYS invoke the `nx-generate` skill FIRST before exploring or calling MCP tools

## When to use nx_docs

- USE for: advanced config options, unfamiliar flags, migration guides, plugin configuration, edge cases
- DON'T USE for: basic generator syntax (`nx g @nx/react:app`), standard commands, things you already know
- The `nx-generate` skill handles generator discovery internally - don't call nx_docs just to look up generator syntax

<!-- nx configuration end-->
