# Lambforge starter - agent & teammate guide (start here)

An Nx monorepo that is a complete, deployable **Lambforge** application: a
GraphQL API behind a federation gateway, live updates over WebSocket
subscriptions (NATS), a web-component frontend, tests, lint and deploys. Clone it, rename it (`node tools/setup/rename.mjs`), and
build the product on top - the `notes` feature is the worked example every
new feature copies.

## Important rule: commits carry no AI signature

Commit messages and pull request descriptions in this repo never contain an
AI / agent attribution: no `Co-Authored-By: Claude ...` (or any other
assistant) trailer, no "Generated with ..." line, no agent name or emoji
footer. The author is the git user, nothing else. This overrides any default
an agent tool ships with. Commit and push only when asked.

## Stack (and what it is not)

| Part | Tech | Port / lambda |
|---|---|---|
| `apps/api` | `@gapi/core` GraphQL (decorators + hand-built graphql-js types), `@rxdi/core` DI, RxJS, MongoDB driver, `@gapi/ac` permissions, NATS pub/sub (`@rxdi/nats`). Not NestJS, not Apollo Server, no ORM. ONE source, two lambdas (`lambforge.yaml` `!switch` on `API_MODE`) | :9000 · lambdas `api` (private subgraph) and `api-subscriptions` (public, WebSocket only) |
| `apps/gateway` | Lambforge federation gateway: one auth function (Firebase ID token -> `user` header) | lambda `gateway` (public: the API's URL) |
| `apps/frontend` | Lit web components (`@rxdi/lit-html`, `@rhtml/component`), `@rxdi/router`, `@rxdi/redux-store`, Apollo via `@rxdi/graphql-client`, Parcel. Not React, no Tailwind | :1234 · lambda `web` (static site) |
| `packages/shared` | `@starter/shared`: the GENERATED GraphQL types + pure rules both sides run | - |
| Tooling | Nx 22 (npm workspaces), TypeScript, ESLint 9 + Prettier, Jest, Playwright, `gcli` | - |

Browser -> gateway (verifies the token) -> API (`context.user`, permission
maps) -> MongoDB. Live updates: the API publishes to NATS, the public
`api-subscriptions` lambda (same source, WebSocket only) delivers them to
the browser's socket. Locally there is no gateway and one API process serves
HTTP and WebSocket: the frontend calls it directly and it verifies the token
itself.

## Principles

- **RxJS first.** Every async flow is an Observable: `defer` / `from` around
  promise APIs, `switchMap` / `mergeMap` / `concatMap` to chain, `forkJoin`
  for parallel work, `catchError` for the failure branch. A Promise only at a
  boundary that demands one (a lambda's default export, a framework hook, a
  test) via `firstValueFrom` at the very end. Resolvers and services return
  the Observable. Not in new or touched code: `await` sequences, `.then`
  chains, `setInterval` loops.
- **The generated introspection is the only API contract.** Never hand-write
  a type that mirrors a GraphQL type; never a JSON string or `JSON` scalar.
- **Default deny.** A resolver missing from the permission maps is refused
  for everyone. The owner / tenant comes from `context.user`, never from an
  argument, and every query carries it.
- **The mode is the entry file.** `src/main.ts` (local), `main.api.ts`,
  `main.subscriptions.ts` each import their `src/modes/<mode>.ts` first; the
  pod never has to be given a mode variable.
- **External connections are modules** (`forRoot` + lazy async factory): no
  connection = the app does not start.
- **Modules and features.** One entry point per module, relative imports
  inside, layers point down, features never import each other - ESLint
  checks it.
- **Thin edges.** Controllers and components hold no logic: services and
  store effects do.
- **Docs with every change** (below).

## Skills (`.agents/skills/`, mirrored at `.claude/skills`)

| Task | Skill |
|---|---|
| Start a product from this repo; add another lambda / app | `new-app` |
| Add a feature end to end (API + types + frontend + tests) | `add-feature` |
| Types, queries, mutations, errors, federation-safe schema | `graphql-conventions` |
| Who may call what: roles, permission maps, owner / tenant scoping | `auth-permissions` |
| MongoDB, repositories, a new external connection, secrets | `data-access` |
| The gateway, a second subgraph | `federation-gateway` |
| Subscriptions, published events, the API's modes, NATS | `subscriptions` |
| A page, component, route, document, provider | `frontend-screen` |
| Actions, reducers, effects, selectors | `frontend-store` |
| Where a file goes, how it imports, ESLint boundaries | `code-structure` |
| Jest specs and the API e2e suite | `testing` |
| Playwright browser tests | `e2e-tests` |
| Build, deploy, CI, lambforge.yaml | `deploy` |
| A webhook / REST lambda; a scheduled job | `plain-lambda-function`, `cron-function` |
| Record a change | `changelog` |
| Framework references | `gapi`, `rxdi`, `rhtml` |
| Nx: explore, run tasks, generate, link packages | `nx-workspace`, `nx-run-tasks`, `nx-generate`, `link-workspace-packages`, `nx-plugins` |
| The Lambforge platform itself (gcli, yaml, MCP, secrets, clusters) | the user-scope `lambforge` skill - not in this repo |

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
npm run e2e:api              # Jest against the BUILT API bundles (E2E_NATS_URI=... adds the two-lambda case)
npm run e2e:frontend         # Playwright, GraphQL mocked (starts Parcel itself)
npm run verify               # lint + typecheck + test + e2e:api + changelog check

npm run introspect           # API on :9000 -> generated types + documents
npx gcli validate            # every lambforge.yaml
npm run deploy               # api, api-subscriptions, gateway, web -> Lambforge (skill deploy)
node scripts/changelog.mjs new <feature> "<summary>"
```

Always run tasks through `nx` / the root scripts (`npx nx <target> <project>`,
projects: `api`, `gateway`, `frontend`, `shared`), never the underlying tool
directly from the root.

## Every change

1. Touched `packages/shared`: `npm run build:shared`, restart the API and
   Parcel.
2. Touched the schema or a `.graphql` file: `npm run introspect` (API
   running), `npm run build:shared`, restart Parcel.
3. A new resolver: its permission entry. A new module / alias: the three
   alias lists (skill `code-structure`).
4. Specs in the same change; `npm run verify`, and `npm run e2e:frontend`
   after UI changes.
5. A changelog fragment + the feature doc; the skill / this file when a
   pattern changed.

## Pitfalls (symptom first)

- The API exits at start with a NATS timeout -> NATS is not running:
  `npm run infra`, or `PUBSUB=memory` in `apps/api/.env`.
- Live updates never arrive -> skill `subscriptions`, Debug.
- `Sign in required` for a signed-in user -> the field is missing from
  `apps/api/src/app/auth/permissions/user.ts`.
- `'x' is a lazy provider ... must be lazy too` at API start -> a provider
  with `deps: [Database]` needs `lazy: true`.
- A permission map / store does not compile after adding a field -> stale
  introspection: `npm run introspect` + `npm run build:shared`.
- An injected service is `undefined` in the frontend -> use
  `@Inject(X) private x!: X` (no constructor injection there), and keep
  `useDefineForClassFields: false`.
- Parcel: `Expression expected` at a decorator -> the ROOT `tsconfig.json`
  lost `experimentalDecorators` (Parcel reads the tsconfig at the workspace
  root, where the lockfile is).
- Parcel serves a stale query / "Cannot find module" -> `npx nx clean frontend`,
  start again.
- Jest: `Must use import to load ES Module ... packages/shared/dist` -> the
  package is missing from the preset's source mapping (`tools/jest/preset.cjs`
  maps every `packages/*` with a `src/index.ts`).
- The editor marks every file with an ESLint error (`couldn't find an
  eslint.config`) while `npm run lint` is clean -> ESLint ran from the
  workspace root; there is no root config. `.vscode/settings.json` sets
  `eslint.workingDirectories` to `apps/*` and `packages/*`; other editors
  need the same, and a new top-level folder of projects needs a pattern there.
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

<!-- nx configuration start-->
<!-- Leave the start & end comments to automatically receive updates. -->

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
