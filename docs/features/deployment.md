# Deployment

**Status:** built 2026-12-02 · **Feature:** `deployment` · skill `deploy`.

The app is nine Lambforge lambdas, one app each, each described by the
`lambforge.yaml` in its folder. `apps/api` is local development only and is
never deployed. The project is YOURS: its id goes into `lambforge.project.json` (empty in the
starter).

| Lambda | Folder | Runtime (environment) | Reachable |
|---|---|---|---|
| `account` | `apps/account` | `nodejs-graphql` | private subgraph - only the gateway |
| `admin` | `apps/admin` | `nodejs-graphql` | private subgraph - only the gateway |
| `todos` | `apps/todos` | `nodejs-graphql` | private subgraph - only the gateway; answers the daily job over NATS |
| `notifications` | `apps/notifications` | `nodejs-graphql` | private subgraph - only the gateway; the outbox listener |
| `subscriptions` | `apps/subscriptions` | `nodejs-graphql` | public, WebSocket: `wss://functions.lambforge.com/<projectId>/subscriptions` |
| `gateway` | `apps/gateway` | `nodejs-graphql-federation` | public: `https://functions.lambforge.com/<projectId>/gateway` |
| `scheduler` | `apps/scheduler` | `nodejs` | private, scale to zero, time trigger `0 5 * * *` |
| `mcp` | `apps/mcp` (yaml only) | `nodejs-graphql-mcp` | public: `https://functions.lambforge.com/<projectId>/mcp` |
| `web` | `apps/frontend` | `static-hosting` | public: `https://<projectId>-web.lambforge.app` (gcli prints `Site:`); `indexCacheControl: 'no-cache'` - `index.html` is revalidated on every visit, so the first visit after a deploy never shows the old site and its old lazy chunks (the hashed files stay cached) |

## How it works

`npm run deploy [-- <lambda>...]` = `scripts/deploy-lambdas.mjs`:

1. `npx gcli project:use <projectId>` FIRST, every time (the id from
   `lambforge.project.json`, or `LAMBFORGE_PROJECT_ID`) - a deploy never
   lands in whatever project the machine used last.
2. `npm run build:shared`.
3. Per lambda, in the order of `TARGETS` (one per app): the subgraphs
   account -> admin -> todos -> notifications (a new subgraph goes here,
   BEFORE the gateway lists it), subscriptions -> gateway -> scheduler ->
   mcp -> web: make the environment match the yaml's `environment:` block
   (create / update / leave), the app's own `npm run build`, `gcli
   lambda:create` the first time or `lambda:update`, then wait until the
   build log says succeeded (fails on `failed` or a timeout).
4. The web app is built with `GRAPH_URL` = the gateway URL, `GRAPH_WS_URL` =
   the subscriptions URL, `MCP_URL`, plus the keys of an optional `web`
   object in `lambforge.project.json` (branding: `APP_NAME`, `APP_THEME`...,
   `theming.md`).
5. It prints the gateway, subscriptions and MCP addresses and a smoke-test
   command.

What ships: each app's `index.js` (its own bundle of `src/main.ts`, with
`@starter/server` and `@starter/shared` inside; `@gapi/core`, `@rxdi/*`,
`graphql`, `rxjs`... are external - the runtime image ships them),
`apps/gateway/index.js`, `apps/scheduler/index.js`, `apps/frontend/dist/`.
One app by hand: `npm run deploy -- <app>` at the root, or `npm run deploy`
in its folder.

## First-time setup

1. `npx gcli login`, `npx gcli project:list`, then put your
   project id into `lambforge.project.json` (`"projectId"`).
2. Check the plan: the runtime / builder image tags in the yamls must be
   allowed, and five environments must fit.
3. Install NATS in the project (marketplace `nats-plugin`); MongoDB as the
   `mongodb-plugin` or Atlas.
4. Create the secret `environment` (dashboard -> Secrets) - every lambda
   mounts it (the API apps copy it into `process.env` with `envSecrets`;
   gateway and scheduler read it with `context.getSecret`). An app's own
   flags (`TRUST_GATEWAY_USER_HEADER`, `NOTIFICATION_DELIVERY`...) are set in
   its `src/mode.ts`, never here:

   | Key | Required | Meaning |
   |---|---|---|
   | `MONGO_URI` | yes | production uses MongoDB (`PERSISTENCE` defaults to `mongo`) |
   | `NATS_SERVER_URI` | yes | e.g. `nats://nats.<projectId>.svc.cluster.local:4222` - the apps AND the scheduler (it asks the daily job over NATS) |
   | `FIREBASE_PROJECT_ID` | yes (default: the Lambforge accounts project) | whose ID tokens are accepted (API + gateway) |
   | `SERVICE_KEY` | no | a long random string a future webhook lambda of ours would send; the gateway turns it into SYSTEM (an empty map today). Empty = nobody is SYSTEM |
   | `APP_URL` | yes | the site address (links in e-mails) |
   | `APP_NAME` | no | the name in e-mails |
   | `PLATFORM_ADMIN_EMAIL` | no | comma-separated admin e-mails |
   | `RESEND_API_KEY`, `MAIL_FROM` | no | e-mail (empty = logged) |
   | `WEB_PUSH_VAPID_PUBLIC_KEY`, `WEB_PUSH_VAPID_PRIVATE_KEY`, `WEB_PUSH_SUBJECT` | no | web push; generate once (`npx web-push generate-vapid-keys`) |
   | `REMINDER_DAYS` | no | how many days ahead the daily job reminds (default 1) |

   Changing a value restarts the lambdas that mount the secret - no redeploy.
5. `npm run deploy`.
6. Add the site's host to the Firebase project's authorized domains (sign-in
   answers `auth/unauthorized-domain` otherwise).

A custom name (`<name>.lambforge.app`): a `domains:` block in
`apps/frontend/lambforge.yaml` (the `lambforge` skill).

## CI

- `.github/workflows/tests.yml` - every push to `main` and every pull
  request to it (a newer run of the same branch cancels the older one):
  lint, types, specs, API e2e (with a NATS service: the daily-job cases),
  changelog check, browser e2e, live browser e2e against the real API
  bundle (`npm run e2e:live`, port 1241) - traces of failures uploaded.
- `.github/workflows/lambforge-deploy.yml` - push to `main`: deploys the
  lambdas whose app folder changed (`apps/<app>/` -> that lambda; a GraphQL
  app also -> `mcp`; `packages/server`, `packages/shared`, the lockfile, the
  project file or the script = all). A push that touches no lambda (docs,
  skills, `apps/api`) deploys nothing: the pick step says `skip=true`,
  because an EMPTY list means ALL to `deploy-lambdas.mjs`. Then it
  smoke-tests the gateway (`{ viewer { role } }` -> `GUEST`). Needs the
  repository variable `LAMBFORGE_PROJECT_ID` and the secret
  `LAMBFORGE_API_TOKEN` (a CI/CD token); skipped until the variable exists,
  and for a commit message with `[ci-skip]`. Manual run: name the lambdas or
  leave empty for all.

## How to test

```bash
npx gcli validate        # every yaml: 0 errors
npm run verify
```

After a deploy:

```bash
curl -s -X POST https://functions.lambforge.com/<projectId>/gateway \
  -H 'content-type: application/json' -d '{"query":"{ viewer { role } }"}'   # {"data":{"viewer":{"role":"GUEST"}}}
```

The scheduler is private: `gcli lambda:test` cannot run it (it calls the
public URL). Read its `[scheduler]` log after 05:00 UTC
(`npx gcli lambda:log --name scheduler`).

## How to debug

| Symptom | Look at |
|---|---|
| `No project id` | `lambforge.project.json` / `LAMBFORGE_PROJECT_ID` |
| A create fails on a limit | the plan: image tags, environments, scale values |
| `<name>: build failed` | the printed log tail; `npx gcli lambda:build:log --name <name>` |
| The site loads but every call fails | the bundle's `GRAPH_URL` (built without the project id), the gateway's own smoke test |
| An API pod never becomes ready | `MONGO_URI` or `NATS_SERVER_URI` (`connection-modules.md`); `ServiceNotFoundError: Service 'mailer'` = the app lacks `NotifierModule.forRoot` |
| Mutations work, live updates do not | `GRAPH_WS_URL` in the bundle; every app lambda on the same NATS (`subscriptions.md`) |
| `the environment secret needs NATS_SERVER_URI` | the scheduler's log: add it to the secret |
| The scheduler answers 500 `no responders` | the `todos` pod is not up, or on another NATS |
| "This data graph is missing a valid configuration" | a subgraph is down, or a type served by two subgraphs differs (`federation-gateway.md`) |
| An assistant does not see a new field | redeploy `mcp` (it reads the schema at pod start) |
