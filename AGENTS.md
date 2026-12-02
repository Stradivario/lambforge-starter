# Lambforge starter - agent & teammate guide (start here)

A **generic starter for modern apps on Lambforge**: sign-in, a GraphQL API
split into domains behind a federation gateway, live updates over
WebSockets, a full notification pipeline (bell, web push, e-mail, per-person
preferences), an installable PWA, two languages, themes and branding by
settings, backend-defined forms, an audit trail, a platform admin panel, a
daily scheduler and an MCP server for AI assistants - all tested and
documented. The only domain is an EXAMPLE: a person's **todo list**, small
enough to read in one sitting and replace with your own.

**Just cloned it?** Say "prepare the project" (skill `prepare-project`):
Node from `.nvmrc`, install, `.env`, build, verify, run.

Lambforge project: `lambforge.project.json` (`projectId` is empty until you
set yours). Every deploy starts with `gcli project:use <your project id>` -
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
| `apps/api` | `@gapi/core` GraphQL (decorators + hand-built graphql-js types), `@rxdi/core` DI, RxJS, MongoDB driver, `@gapi/ac` permissions, NATS pub/sub (`@rxdi/nats`). Not NestJS, not Apollo Server, no ORM. **ONE source, several lambdas** (`lambforge.yaml` `!switch` on `API_MODE`) | :9000 (everything in one process) · private subgraph `api` (every domain) · public WebSocket lambda `subscriptions` |
| `apps/gateway` | Lambforge federation gateway: one auth function (Firebase ID token -> `user` header, the scheduler's key -> SYSTEM, the caller's language) | lambda `gateway` (public: the API's URL) |
| `apps/scheduler` | plain lambda with a time trigger: once a day it asks the API to run the daily jobs | lambda `scheduler` (private, scale to zero) |
| `apps/mcp` | no code: `lambforge.yaml` turns curated GraphQL operations into MCP tools for an AI assistant | lambda `mcp` (public) |
| `apps/frontend` | Lit web components (`@rxdi/lit-html`, `@rhtml/component`), `@rxdi/router`, `@rxdi/redux-store` 7 (typed effects), Apollo via `@rxdi/graphql-client`, Parcel, a PWA. Not React, no Tailwind | :1234 · lambda `web` (static site) |
| `packages/shared` | `@starter/shared`: the GENERATED GraphQL types + the pure rules both sides run (forms, notification texts, BG/EN messages, dates, the todo rules) | - |
| Tooling | Nx 22 (npm workspaces), TypeScript, ESLint 9 + Prettier, Jest, Playwright, `gcli` | - |

Browser -> gateway (verifies the token) -> the `api` subgraph
(`context.user`, permission maps, then the owner check in the service) ->
MongoDB. Live: whoever publishes goes through NATS; the public
`subscriptions` lambda delivers to the browser's socket. Locally there is no
gateway and ONE API process serves every domain over HTTP and WebSocket.

## What is in the box

| Layer / domain | What it is | Doc |
|---|---|---|
| `database` | connection module + `Stores` (one contract over MongoDB and memory), replica-set reconnect | `docs/features/connection-modules.md` |
| `auth` | Firebase tokens, roles GUEST/USER/ADMIN/SYSTEM, default-deny permission maps, the audit map | `docs/features/platform-auth.md` |
| `audit` | who changed what (`AuditLog`) | `docs/features/account.md` |
| `notifier` | the notification pipeline: outbox, NATS, dispatcher, bell / e-mail / push, preferences | `docs/features/notifications.md` |
| `account` | `me` (records the account), own activity, forms, the admin panel | `docs/features/account.md`, `admin.md` |
| `todos` | **the example domain**: CRUD with a backend-defined form, live on every device, the daily reminder | `docs/features/todos.md` |
| `notifications` | the inbox, the settings, push devices, the live stream | `docs/features/notifications.md` |
| frontend | shell, sign-in (+ two-step), themes, languages, PWA, profile, inbox, admin, todos | `docs/features/README.md` |

Not in the box, as recipes: multi-tenancy (skill `multi-tenancy`), a new
domain or lambda (`add-feature`, `federation-gateway`), a webhook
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
- **The mode is the entry file.** `src/main.ts` (local: everything),
  `main.api.ts`, `main.subscriptions.ts` each import their `src/modes/<mode>.ts`
  first; the pod never has to be given a mode variable.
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
  inside, layers point down, domains and features never import each other -
  ESLint checks it.
- **Thin edges.** Controllers and components hold no logic: services and
  store effects do.
- **Docs with every change** (below).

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
| The gateway; split a domain into its own lambda | `federation-gateway` |
| Subscriptions, published events, the API's modes, NATS | `subscriptions` |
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
npm install
cp apps/api/.env.example apps/api/.env
npm run infra                # NATS on :4222 (docker); or PUBSUB=memory in apps/api/.env
npm run build:shared         # the apps import packages/shared's dist/
npm start                    # api :9000 (+ /altair playground) and web :1234
npx nx start api             # one app

npm run lint                 # ESLint + Prettier + module boundaries (lint:fix to fix)
npm run typecheck
npm test                     # Jest unit specs (src/**/*.spec.ts)
npm run e2e:api              # Jest against the BUILT API bundles (E2E_NATS_URI + E2E_MONGO_URI add the two-lambda case)
npm run e2e:frontend         # Playwright, GraphQL mocked (starts Parcel itself; E2E_PORT=<port> if :1234 is taken)
npm run verify               # lint + typecheck + test + e2e:api + changelog check

npm run introspect           # API on :9000 -> generated types + documents
npx gcli validate            # every lambforge.yaml
npm run deploy               # every lambda -> Lambforge, after `gcli project:use` (skill deploy)
node tools/setup/rename.mjs <name> "<Display name>"   # make it your app
node scripts/changelog.mjs new <feature> "<summary>"
```

Always run tasks through `nx` / the root scripts (`npx nx <target> <project>`,
projects: `api`, `gateway`, `scheduler`, `mcp`, `frontend`, `shared`), never the underlying tool
directly from the root.

## Every change

1. Touched `packages/shared`: `npm run build:shared`, restart the API and
   Parcel.
2. Touched the schema or a `.graphql` file: `npm run introspect` (API
   running), `npm run build:shared`, restart Parcel.
3. A new resolver: its permission entry, its owner check in the service, and
   (a mutation) its line in `auth/permissions/audit.ts`; a tool an assistant
   should have: `apps/mcp/lambforge.yaml`. A new module / alias: the three
   alias lists (skill `code-structure`).
4. A new user-facing sentence: both languages (skill `i18n`).
5. Specs in the same change; `npm run verify`, and `npm run e2e:frontend`
   after UI changes.
6. A changelog fragment + the feature doc; the skill / this file when a
   pattern changed.

## Pitfalls (symptom first)

- The API exits at start with a NATS timeout -> NATS is not running:
  `npm run infra`, or `PUBSUB=memory` in `apps/api/.env`.
- Live updates stop until a refresh / `[auth] rejected token: "exp"` in the
  `subscriptions` log -> a socket that re-sent an expired token: every
  connect must ask for a fresh one (`connectionParams` in `core/core.module.ts`;
  `docs/features/notifications.md`, Live).
- The bell updates but the list does not -> the page loads once (from
  `this.app.user$`); load with `this.app.live('<CATEGORY>')` and it reloads
  on a related live notification (skill `frontend-store`).
- Notifications wait until the daily job -> with NATS, a notice is delivered
  by a process that serves the `notifications` domain (not the WebSocket
  lambda); a split-off domain needs it running (skill `notifications`).
- Sign-in hangs / `not primary and secondaryOk=false` in a lambda log -> a
  MongoDB replica set reached through one address; the API reconnects to the
  members itself, look for `[database] replica set` in the log
  (`docs/features/connection-modules.md`).
- `Sign in required` for a signed-in user -> the field is missing from
  `apps/api/src/app/auth/permissions/user.ts`.
- `audit.spec` fails -> a new mutation needs its line in
  `auth/permissions/audit.ts` (an action, or `{ none: 'why' }`).
- Sign-in fails for an account with two-step verification -> the sign-in
  card handles it (`secondFactors` in `core/auth/platform-auth.ts`); a host
  missing from the accounts project's authorized domains answers
  `auth/unauthorized-domain`.
- A deploy went to the wrong project -> `gcli project:use <your project id>`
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
- Parcel: `Expression expected` at a decorator -> the ROOT `tsconfig.json`
  lost `experimentalDecorators` (Parcel reads the tsconfig at the workspace
  root, where the lockfile is).
- Parcel serves a stale query / "Cannot find module" -> `npx nx clean frontend`,
  start again. The browser runs code you already changed -> stop Parcel,
  `rm -rf .parcel-cache apps/frontend/.dev-dist`, start again.
- Playwright tests the wrong app -> it reuses whatever runs on :1234:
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
- Playwright `Executable doesn't exist` -> `npx playwright install chromium`.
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
