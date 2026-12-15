---
name: new-app
description: Turn this starter into a real application - right after cloning (rename.mjs, your Lambforge project id, the `environment` secret, first deploy), replace the `todos` example with the app's first domain (the exact files it spans across apps/todos / packages/server / shared / frontend / e2e / mcp), add another lambda (another API app = a subgraph, a REST webhook, a cron job). USE WHEN starting a new product from this repo, right after cloning it, or when adding a new app under apps/.
---

# Start a new app from the starter

## Right after cloning

```bash
git clone <starter> my-app && cd my-app
node tools/setup/rename.mjs my-app "My App"   # scope @my-app/*, display name, db name (--dry-run first)
npm run setup                                 # npm install (regenerates the lockfile), apps/api/.env (PUBSUB=memory), build:shared
npm start                                     # api :9000 (every app's module, /altair, /voyager) + web :1234
npm run verify && npm run e2e:frontend        # green before changing anything
```

Then (skill `deploy`, "First time"):

1. Your project id into `lambforge.project.json` (`projectId`), then
   `npx gcli project:use <your project id>`.
2. The `nats-plugin` and `mongodb-plugin`, the secret `environment`
   (`MONGO_URI`, `NATS_SERVER_URI`, `FIREBASE_PROJECT_ID`, `APP_URL`,
   `NODE_ENV=production`, optional `SERVICE_KEY`, mail / admin / push keys).
3. `npm run deploy`; the site's host into the Firebase project's
   authorized domains.
4. Your own Firebase project (optional): `FIREBASE_*` in the `web` object of
   `lambforge.project.json` (build time) and `FIREBASE_PROJECT_ID` in the
   secret (skill `auth-permissions`).
5. Branding: `APP_NAME`, `APP_THEME`, `APP_PRIMARY`... (skill `theming`).

## Shape the product before the code

1. Write `docs/features/<feature>.md` for the first domain: who uses it,
   the entities, who may see what, the screens.
2. Decide the tenant model now. `todos` is owner-scoped (`userId`). Data
   shared by a group of people needs workspaces + members + an access check
   in every service (skill `multi-tenancy`) - retrofitting it is expensive.
3. Build the first domain end to end (skill `add-feature`), then delete
   the example below. `npm run verify` + `npm run e2e:frontend` show what
   is left.

## The `todos` example - every file it spans

**The app** (`apps/todos`) - the whole lambda: `src/todos/` (module,
controller, service, jobs + `todos.jobs.responder.ts`, records, types,
index), `mode.ts`, `config.ts`, `app.module.ts`, `main.ts`, `index.ts`,
`lambforge.yaml`, `package.json`, `project.json`. Rename it into your first
app, or delete it once your app exists - and with it its wiring:
`apps/api/src/app.module.ts` + `apps/api/package.json` (dependency,
`build:e2e`), `Entry` / `BUNDLES` in `apps/api/e2e/support/api-server.ts`,
`SUBGRAPHS` in `apps/api/e2e/composition.e2e-spec.ts`, `TARGETS` in
`scripts/deploy-lambdas.mjs`, `subgraphs` in `apps/gateway/lambforge.yaml`,
the pick lines in `.github/workflows/lambforge-deploy.yml`.

**Layers** (`packages/server/src`)
- Nothing todo-specific in `changes/`: the kind is a string the service
  tells (`kind: 'Todo'` in `todos.service.ts`) and the frontend's
  `LIVE_FIELDS.Todo` (`core/providers/api/live-cache.ts`).
- `base/constants.ts` (`REMINDER_DAYS`), `database/database.tokens.ts`
  (`'todos'` in `COLLECTIONS`), `database/mongo-stores.ts` (`INDEXES`),
  `database/memory-stores.spec.ts`.
- `auth/permissions/user.ts`, `audit.ts`, `permissions.spec.ts`.

**Other apps**
- `apps/subscriptions/src/subscriptions/todos.subscription.ts` + its line
  in `subscriptions.module.ts`.
- `apps/admin/src/admin/admin.service.ts` + `admin.types.ts` (`todosOpen`,
  `todosDone`, per-person `todos` count).
- `apps/account/src/forms/forms.controller.ts` (the todo form).
- **Keep the daily job**: `TodoJobsResponder` answers
  `starter.jobs.daily` over NATS and `todos.jobs.ts` does the reminders +
  the outbox sweep - move both to the app that owns your data (the
  scheduler's subjects and report fields are in `apps/scheduler/src/main.ts`).

**API e2e** (`apps/api/e2e`) - `todos.e2e-spec.ts`, the todo constants in
`support/scenario.ts`, the todo cases in `auth.e2e-spec.ts`,
`subscriptions.e2e-spec.ts`, `admin.e2e-spec.ts`, `composition.e2e-spec.ts`.

**Shared** (`packages/shared/src`)
- `todos/` + its export in `index.ts`; `TODO_FORM` in `forms/index.ts` and
  the `todo.*` texts in `forms/texts.ts`; `TODO_*` in `activity/index.ts`;
  `TODOS_DUE` in `i18n/notifications.ts`, `TODOS` + `CATEGORY_OF` in
  `notify/index.ts`; `error.todo.*`, `thing.todo`, `notification.TODOS_DUE.*`
  in `i18n/messages.ts`. Then `npm run introspect` + `npm run build:shared`.

**Frontend** (`apps/frontend/src/app`)
- `todos/`, `core/providers/todos/`, `core/i18n/dict/todos.ts` (+ its
  entry in `core/i18n/i18n.ts`).
- `core/navigation/pages.ts` (`PATHS.todos` is the home `/` - give it to
  your first page; `AdminGuard`, `welcome`, `not-found` and `app-shell`
  link to it), `app.module.ts` (the route), `shared/icons/index.ts`,
  `nav.todos` + the welcome text in `core/i18n/dict/common.ts`,
  `profile.category.TODOS` in `dict/profile.ts`, the todo tiles / column in
  `admin/components/admin-page` + `dict/admin.ts`.

**Browser e2e** - `e2e/todos.spec.ts`, `e2e/support/mocks/todos.ts` (+ its
spread in `support/graphql-mock.ts`), `todo()` in `mocks/factories.ts`,
`todos` in `mocks/state.ts` (the mock's mutations call
`state.changed('Todo', ...)`), `e2e-live/admin.spec.ts` (creates a todo).

**MCP** - `ListTodos`, `CreateTodo`, `UpdateTodo`, `SetTodoDone` in
`apps/mcp/lambforge.yaml`.

**Docs** - the todos feature doc and its row in `docs/features/README.md`,
a changelog fragment (skill `changelog`).

## Add another lambda (`apps/<name>`)

| Need | How |
|---|---|
| Another API app (a subgraph) - a new domain | below, "Another API app" |
| Webhook, upload, any REST endpoint | skill `plain-lambda-function` (public, verifies its caller) |
| Something on a schedule | a NATS responder in the app that owns the data + a line in `JOBS` of the scheduler, or a new lambda (skill `cron-function`) - never a timer in an app |
| More tools for AI assistants | operations in `apps/mcp/lambforge.yaml` (skill `mcp-server`) |

Every lambda is an app with `lambforge.yaml`, `build.sh`, `package.json`,
`project.json`, `eslint.config.mjs`, `jest.config.cjs`; add it to `TARGETS`
in `scripts/deploy-lambdas.mjs` and a pick line in
`.github/workflows/lambforge-deploy.yml`. `npx gcli validate` checks the
yaml.

### Another API app (a subgraph)

One app = one lambda, a plain `@gapi/core` app - no shared bootstrap
helper; the same `AppModule` lines in several apps are accepted on purpose.
Say it is `billing`:

1. Copy `apps/todos` (or `apps/account`) to `apps/billing`: `src/mode.ts`
   (`TRUST_GATEWAY_USER_HEADER='true'`, imported first), `config.ts`
   (`LambforgeConfig`, pub/sub `protocol` only), `app.module.ts`
   (`NatsModule` when `PUBSUB=nats`, `CoreModule.forRoot(LambforgeConfig)`,
   `DatabaseModule`, `HealthModule`, the layers it uses -
   `NotifierModule.forRoot` if it notifies - and its domain module;
   `providers: [...authProviders]`), `main.ts` (`Bootstrap(AppModule)` +
   `export { LambforgeConfig }`), `index.ts` (its module(s) for
   `apps/api`), `src/billing/` (the domain).
2. `lambforge.yaml`: `name` / `route: billing`, `network: ['private']`,
   the `environment` secret. `package.json` `@starter/billing`,
   `project.json` `"name": "billing"`.
3. Local: the module in `apps/api/src/app.module.ts`, `@starter/billing`
   in `apps/api/package.json` and a build in its `build:e2e`.
4. Tests: `'billing'` in `Entry` / `BUNDLES` of
   `apps/api/e2e/support/api-server.ts` and in `SUBGRAPHS` of
   `apps/api/e2e/composition.e2e-spec.ts`.
5. Deploy: `TARGETS` in `scripts/deploy-lambdas.mjs` (BEFORE the gateway),
   `subgraphs` of `apps/gateway/lambforge.yaml`, the CI pick line + the
   `mcp` line in `.github/workflows/lambforge-deploy.yml`.
6. `npm install` (links the workspace), `npx nx sync`.

Share code between lambdas through `packages/shared` (pure, both sides)
or `packages/server` (`@starter/server`, the API apps' layers) - only what
more than one app uses; a new layer is a folder there with its row in the
package's ESLint `layers`, not a new package. Apps never import each other.

## Keep it true

Every change: a changelog fragment, the feature doc, and the skill /
AGENTS.md line that changed (skill `changelog`).
