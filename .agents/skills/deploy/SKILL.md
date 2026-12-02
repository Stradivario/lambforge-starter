---
name: deploy
description: Build and deploy this repo to Lambforge - your project id in lambforge.project.json, `gcli project:use` first, the six lambdas (api, subscriptions, gateway, scheduler, mcp, web), scripts/deploy-lambdas.mjs, the `environment` secret (changing a value restarts the lambdas, no redeploy), the MongoDB / NATS plugins, first-time setup, CI, smoke tests, lambforge.yaml as the source of truth. USE BEFORE deploying, changing a lambforge.yaml (scaling, secrets, runtime image, trigger), setting up CI, or when a deploy or a build fails.
---

# Deploy

Doc: `docs/features/deployment.md`. Platform: the `lambforge` skill
(`deploy.md`, `yaml.md`, `static.md`, `config.md`, `domains.md`).

**Your project** goes into `lambforge.project.json` (`projectId`, empty in
the starter) or `LAMBFORGE_PROJECT_ID`. Before ANY `gcli` command:
`npx gcli project:use <your project id>` - gcli remembers the last project
of the machine. `npm run deploy` does it itself, first thing, and refuses
to run without an id.

| Lambda | Folder | Runtime | Network |
|---|---|---|---|
| `api` | `apps/api` (`API_MODE=api`) | `nodejs-graphql` | private subgraph: every domain |
| `subscriptions` | `apps/api` (`API_MODE=subscriptions`) | `nodejs-graphql` | public, WebSocket only |
| `gateway` | `apps/gateway` | `nodejs-graphql-federation` | public - the API's URL |
| `scheduler` | `apps/scheduler` | `nodejs` | private, time trigger `0 5 * * *`, scale to zero |
| `mcp` | `apps/mcp` (yaml only) | `nodejs-graphql-mcp` | public - AI assistants |
| `web` | `apps/frontend` | `static-hosting` | public - the site |

## Deploy

```bash
npx gcli validate                 # every lambforge.yaml
npm run verify                    # lint, types, specs, API e2e, changelog
npm run deploy                    # all six, in order, waiting for each build
npm run deploy -- api mcp         # only these
```

`scripts/deploy-lambdas.mjs` per lambda: environment (created / updated
from the yaml's `environment:` block) -> `npm run build` -> `lambda:create`
or `lambda:update` -> waits until the platform build succeeded. Order (the
`TARGETS` list): `api`, `subscriptions`, `gateway`, `scheduler`, `mcp`,
`web`. The web app is built with the project's `GRAPH_URL` (gateway),
`GRAPH_WS_URL` (subscriptions), `MCP_URL`, plus the optional `web` object
of `lambforge.project.json` (`APP_NAME`, `FIREBASE_*`... at build time).

After an API schema change: deploy `api` AND `mcp` (it reads the schema at
pod start). One API lambda by hand: `cd apps/api && npm run deploy:api`;
the web app only through the root script (it needs the URLs). Never
`gcli apply` for `apps/api`: it sees the modes as one lambda and would ship
the local entry.

## First time

1. `gcli login` (the person runs it), `npx gcli project:list`, the id into
   `lambforge.project.json`, `npx gcli project:use <id>`.
2. MCP `GetProjectEntitlement`: fit `scaleOptions` to the plan.
3. Plugins: `npx gcli plugin:install --name nats-plugin` and
   `--name mongodb-plugin` (in-project services, no credentials).
4. Secret `environment` (MCP `CreateSecretMap`, values on the dashboard's
   Secrets page); `api`, `subscriptions`, `gateway`, `scheduler` mount it:

   | Key | Value |
   |---|---|
   | `NODE_ENV` | `production` (else in-memory data + the playground) |
   | `MONGO_URI` | `mongodb://mongodb.<projectId>.svc.cluster.local:27017/<db>` |
   | `NATS_SERVER_URI` | `nats://nats.<projectId>.svc.cluster.local:4222` |
   | `FIREBASE_PROJECT_ID` | the accounts project - the same one the web build signs in with (default `graphql-server-2ea53`) |
   | `SERVICE_KEY` | `openssl rand -hex 24` - the scheduler's proof |
   | `GATEWAY_URL` | `https://functions.lambforge.com/<projectId>/gateway` (the scheduler calls it) |
   | `APP_URL`, `APP_NAME` | the site address and name used in e-mails |
   | `RESEND_API_KEY`, `MAIL_FROM` | optional: without a key e-mails are only logged |
   | `PLATFORM_ADMIN_EMAIL` | optional: who is ADMIN (verified e-mails, comma separated) |
   | `WEB_PUSH_VAPID_PUBLIC_KEY`, `_PRIVATE_KEY`, `WEB_PUSH_SUBJECT` | optional: `npx web-push generate-vapid-keys` ONCE; changing them drops every device |
5. `npm run deploy`. Give the person the `Site:` URL of `web`.
6. The Firebase project -> Authentication -> authorized domains: EVERY host
   the site is opened on, or sign-in answers `auth/unauthorized-domain`.

**Changing a secret value** restarts every lambda that mounts it - no
redeploy. A yaml edit (which secrets, scaling, trigger) needs one.

## CI

`.github/workflows/lambforge-deploy.yml`: on push to `main`, the lambdas
whose folder changed (`packages/shared` = all; an `apps/api` change also
redeploys `mcp`). Needs the repository variable `LAMBFORGE_PROJECT_ID` and
the secret `LAMBFORGE_API_TOKEN` (a CI/CD token). Skipped until the variable
exists. `.github/workflows/tests.yml` runs the tests.

## Rules

- `lambforge.yaml` is the source of truth for route, scaling, secrets,
  trigger and runtime image; its comments carry the reasons.
- A failed build must stop the deploy: the previous artifact would ship.
- Keep `options.bundler.external` equal to what the runtime image provides.
- Never commit `dist/`, `index.js`, `.env`. Secrets never in a yaml, a
  commit or the chat.
- Never say "deployed" without the build finished and a smoke test:

  ```bash
  P=<your project id>; G=https://functions.lambforge.com/$P/gateway
  curl -s -X POST $G -H 'content-type: application/json' -d '{"query":"{ viewer { role } }"}'  # GUEST
  curl -s -X POST $G -H 'content-type: application/json' -d '{"query":"{ todos { id } }"}'     # Sign in required
  curl -sI https://$P-web.lambforge.app/                                                       # 200 text/html
  npx gcli lambda:test --name scheduler                                                         # the job report
  ```

## Debug

`npx gcli lambda:build:log --name <n>` (the `Status:` line),
`npx gcli lambda:log --name <n>`; MCP `GetLambdaBuildStatus`, `GetLambdaLogs`.

| Symptom | Cause |
|---|---|
| `No project id` | `lambforge.project.json` `projectId` empty and no `LAMBFORGE_PROJECT_ID` |
| Data disappears / `[database] in-memory persistence` | `NODE_ENV=production` missing in the secret |
| `not primary and secondaryOk=false` | MongoDB replica set behind one address (skill `data-access`) |
| The gateway answers "This data graph is missing a valid configuration" | `api` is down or its schema does not compose (skill `federation-gateway`) |
| Everyone is GUEST | `FIREBASE_PROJECT_ID` differs from the web build's project |
| The scheduler fails: `needs GATEWAY_URL and SERVICE_KEY` / `Sign in required` | the secret lacks them, or `SERVICE_KEY` differs |
| No e-mails | `RESEND_API_KEY` empty (`[mail] (not sent...)` in the log) or `MAIL_FROM` not on a verified domain |
