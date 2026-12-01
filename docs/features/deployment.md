# Deployment

**Status:** ready, not yet run against a project 2026-11-30 · **Feature:** `deployment`

The app is four Lambforge lambdas from three folders, each described by the
`lambforge.yaml` in its folder (`apps/api` builds two - `API_MODE`):

| Lambda | Folder | Runtime (environment) | Reachable |
|---|---|---|---|
| `api` | `apps/api` (`API_MODE=api`) | `nodejs-graphql` | private - only the gateway |
| `api-subscriptions` | `apps/api` (`API_MODE=subscriptions`) | `nodejs-graphql` | public, WebSocket: `wss://functions.lambforge.com/<projectId>/subscriptions` |
| `gateway` | `apps/gateway` | `nodejs-graphql-federation` | public: `https://functions.lambforge.com/<projectId>/gateway` |
| `web` | `apps/frontend` | `static-hosting` | public: `https://<projectId>-web.lambforge.com` |

## How it works

`npm run deploy [-- <lambda>...]` = `scripts/deploy-lambdas.mjs`:

1. `npm run build:shared`.
2. Per lambda, in the order api -> api-subscriptions -> gateway -> web: make the environment
   match the yaml (create / update / leave), `npm run build` in the app,
   `gcli lambda:create` the first time or `lambda:update`, then poll
   `gcli lambda:build:log` until `Status: succeeded` (fails on `failed` or
   after 10 minutes).
3. The web app is built with `GRAPH_URL` = the gateway URL and
   `GRAPH_WS_URL` = the subscriptions URL, from the project
   id in `lambforge.project.json` (or `LAMBFORGE_PROJECT_ID`).

What ships: `apps/api/index.js` (bundle of the entry `API_MODE` selects,
runtime packages external), `apps/gateway/index.js` (bundle incl. `jose`),
`apps/frontend/dist/` (the upload excludes everything else: `.gignore`).

## First-time setup

1. `npx @gapi/gcli login`, `project:list`, `project:use <id>`; write the id
   into `lambforge.project.json`.
2. Check the plan (`GetProjectEntitlement`): the runtime / builder image tags
   in the three yamls must be allowed, and three environments must fit.
3. Install NATS in the project (marketplace `nats-plugin`; MongoDB can be
   the `mongodb-plugin` or Atlas).
4. Create the secret `environment` (dashboard -> Secrets, or MCP
   `CreateSecretMap`): `MONGO_URI` (required: production uses MongoDB; the
   plugin: `mongodb://mongodb.<projectId>.svc.cluster.local:27017/<db>`),
   `NATS_SERVER_URI` (`nats://nats.<projectId>.svc.cluster.local:4222`),
   `FIREBASE_PROJECT_ID`, `PLATFORM_ADMIN_EMAIL`.
5. `npm run deploy`.
6. Add the site host to the Firebase project's authorized domains.

## CI

- `.github/workflows/tests.yml` - every push: lint, types, specs, API e2e,
  changelog check, browser e2e.
- `.github/workflows/lambforge-deploy.yml` - push to `main`: deploys the
  lambdas whose folder changed (`packages/shared`, the lockfile or the script
  = all), then smoke-tests the gateway. Needs the repository variable
  `LAMBFORGE_PROJECT_ID` and the secret `LAMBFORGE_API_TOKEN`; skipped until
  the variable exists. Manual run: pick lambdas or leave empty for all.

## How to test

```bash
npx gcli validate        # every yaml (and API_MODE variant): 0 errors
npm run verify
```

After a deploy: the smoke tests in skill `deploy`.

## How to debug

| Symptom | Look at |
|---|---|
| `No project id` | `lambforge.project.json` |
| A create fails on a limit | the plan: image tags, `maxEnvironments`, scale values |
| `<name>: build failed` | the printed log tail; `gcli lambda:build:log --name <name>` |
| The site loads but every call fails | the bundle's `GRAPH_URL` (built without the project id), CORS, the gateway's own smoke test |
| An API pod never becomes ready | `MONGO_URI` or `NATS_SERVER_URI` (connection-modules.md) |
| Mutations work, live updates do not | `GRAPH_WS_URL` in the bundle; both API lambdas on the same NATS (subscriptions.md) |

## Known limits

- The deploy script has not been run against a live project from this repo
  yet; it is the legends script adapted (same gcli commands).
- Do not use `gcli apply` here: for `apps/api` it sees `local` and `api` as
  one lambda name (`gcli validate` lists `API_MODE=local` and
  `API_MODE=subscriptions`) and would deploy the local entry as `api`.
- One stage. Per-stage values: `!switch` on a deploy variable in the yamls
  (the `lambforge` skill, `yaml.md`).
- Custom domain / `<name>.lambforge.app`: a `domains:` block in
  `apps/frontend/lambforge.yaml` (gcli README, *Domains in lambforge.yaml*).
