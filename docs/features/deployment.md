# Deployment

**Status:** built 2026-12-02 · **Feature:** `deployment` · skill `deploy`.

The app is six Lambforge lambdas from five folders, each described by the
`lambforge.yaml` in its folder (`apps/api` builds two - `API_MODE`). The
project is YOURS: its id goes into `lambforge.project.json` (empty in the
starter).

| Lambda | Folder | Runtime (environment) | Reachable |
|---|---|---|---|
| `api` | `apps/api` (`API_MODE=api`) | `nodejs-graphql` | private - only the gateway |
| `subscriptions` | `apps/api` (`API_MODE=subscriptions`) | `nodejs-graphql` | public, WebSocket: `wss://functions.lambforge.com/<projectId>/subscriptions` |
| `gateway` | `apps/gateway` | `nodejs-graphql-federation` | public: `https://functions.lambforge.com/<projectId>/gateway` |
| `scheduler` | `apps/scheduler` | `nodejs` | private, scale to zero, time trigger `0 5 * * *` |
| `mcp` | `apps/mcp` (yaml only) | `nodejs-graphql-mcp` | public: `https://functions.lambforge.com/<projectId>/mcp` |
| `web` | `apps/frontend` | `static-hosting` | public: `https://<projectId>-web.lambforge.app` (gcli prints `Site:`) |

## How it works

`npm run deploy [-- <lambda>...]` = `scripts/deploy-lambdas.mjs`:

1. `gcli project:use <projectId>` FIRST, every time (the id from
   `lambforge.project.json`, or `LAMBFORGE_PROJECT_ID`) - a deploy never
   lands in whatever project the machine used last.
2. `npm run build:shared`.
3. Per lambda, in the order api -> subscriptions -> gateway -> scheduler ->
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

What ships: `apps/api/index.js` (the bundle of the entry `API_MODE` selects;
`@gapi/core`, `@rxdi/*`, `graphql`, `rxjs`... are external - the runtime image
ships them), `apps/gateway/index.js`, `apps/scheduler/index.js`,
`apps/frontend/dist/` (each upload limited by `.gignore`).

Do not use `gcli apply` for `apps/api`: it would see one lambda name for
several `API_MODE`s. The script (or `npm run deploy:api` /
`deploy:subscriptions` in `apps/api`) passes the mode.

## First-time setup

1. `npx @gapi/gcli login`, `npx @gapi/gcli project:list`, then put your
   project id into `lambforge.project.json` (`"projectId"`).
2. Check the plan: the runtime / builder image tags in the yamls must be
   allowed, and five environments must fit.
3. Install NATS in the project (marketplace `nats-plugin`); MongoDB as the
   `mongodb-plugin` or Atlas.
4. Create the secret `environment` (dashboard -> Secrets) - every lambda
   mounts it (`api` / `subscriptions` copy it into `process.env` with
   `envSecrets`; gateway and scheduler read it with `context.getSecret`):

   | Key | Required | Meaning |
   |---|---|---|
   | `MONGO_URI` | yes | production uses MongoDB (`PERSISTENCE` defaults to `mongo`) |
   | `NATS_SERVER_URI` | yes | e.g. `nats://nats.<projectId>.svc.cluster.local:4222` |
   | `FIREBASE_PROJECT_ID` | yes (default: the Lambforge accounts project) | whose ID tokens are accepted (API + gateway) |
   | `SERVICE_KEY` | yes, for the daily job | a long random string; the scheduler sends it, the gateway turns it into SYSTEM |
   | `GATEWAY_URL` | yes, for the daily job | `https://functions.lambforge.com/<projectId>/gateway` - where the scheduler calls |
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

- `.github/workflows/tests.yml` - every push: lint, types, specs, API e2e,
  changelog check, browser e2e (traces of failures uploaded).
- `.github/workflows/lambforge-deploy.yml` - push to `main`: deploys the
  lambdas whose folder changed (`apps/api` = api + subscriptions + mcp;
  `packages/shared`, the lockfile, the project file or the script = all), then
  smoke-tests the gateway (`{ viewer { role } }` -> `GUEST`). Needs the
  repository variable `LAMBFORGE_PROJECT_ID` and the secret
  `LAMBFORGE_API_TOKEN` (a CI/CD token); skipped until the variable exists,
  and for a commit message with `[ci-skip]`. Manual run: name the lambdas or
  leave empty for all.

## How to test

```bash
npx gcli validate        # every yaml (and API_MODE variant): 0 errors
npm run verify
```

After a deploy:

```bash
curl -s -X POST https://functions.lambforge.com/<projectId>/gateway \
  -H 'content-type: application/json' -d '{"query":"{ viewer { role } }"}'   # {"data":{"viewer":{"role":"GUEST"}}}
npx gcli lambda:test --name scheduler                                     # the daily job once
```

## How to debug

| Symptom | Look at |
|---|---|
| `No project id` | `lambforge.project.json` / `LAMBFORGE_PROJECT_ID` |
| A create fails on a limit | the plan: image tags, environments, scale values |
| `<name>: build failed` | the printed log tail; `gcli lambda:build:log --name <name>` |
| The site loads but every call fails | the bundle's `GRAPH_URL` (built without the project id), the gateway's own smoke test |
| An API pod never becomes ready | `MONGO_URI` or `NATS_SERVER_URI` (`connection-modules.md`) |
| Mutations work, live updates do not | `GRAPH_WS_URL` in the bundle; both API lambdas on the same NATS (`subscriptions.md`) |
| `the environment secret needs GATEWAY_URL and SERVICE_KEY` | the scheduler's log: add both to the secret |
| An assistant does not see a new field | redeploy `mcp` (it reads the schema at pod start) |
