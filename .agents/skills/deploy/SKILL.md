---
name: deploy
description: Build and deploy this repo to Lambforge - the four lambdas (api, api-subscriptions, gateway, web), scripts/deploy-lambdas.mjs, the project id, the `environment` secret, first-time setup, CI deploys on push to main, smoke tests, lambforge.yaml as the source of truth. USE BEFORE deploying, changing a lambforge.yaml (scaling, secrets, runtime image), setting up CI, or when a deploy or a build fails.
---

# Deploy

Doc: `docs/features/deployment.md`. Platform: the `lambforge` skill
(`deploy.md`, `yaml.md`, `static.md`, `config.md`).

| Lambda | Folder | Runtime | Network |
|---|---|---|---|
| `api` | `apps/api` (`API_MODE=api`) | `nodejs-graphql` | private (subgraph) |
| `api-subscriptions` | `apps/api` (`API_MODE=subscriptions`) | `nodejs-graphql` | public, WebSocket only (route `subscriptions`) |
| `gateway` | `apps/gateway` | `nodejs-graphql-federation` | public - the API's URL |
| `web` | `apps/frontend` | `static-hosting` | public - the site |

## Deploy

```bash
npx gcli validate                 # every lambforge.yaml: unknown keys, wrong types
npm run verify                    # lint, types, specs, API e2e, changelog
npm run deploy                    # all four, in order, waiting for each build
npm run deploy -- gateway web     # only these
```

`scripts/deploy-lambdas.mjs` per lambda: environment (created / updated from
the yaml) -> `npm run build` -> `lambda:create` or `lambda:update` -> waits
until the platform build succeeds. Order: api, api-subscriptions, gateway,
web. The web app is built with `GRAPH_URL=<functions url>/<projectId>/gateway`
and `GRAPH_WS_URL=wss://.../<projectId>/subscriptions`.

One lambda by hand: `cd apps/api && npm run deploy:api` (or
`deploy:subscriptions`, `deploy:all`), `cd apps/gateway && npm run deploy`;
the web app needs `GRAPH_URL` / `GRAPH_WS_URL` set for its build - use the
root script.

`gcli validate` checks the yamls, but do not `gcli apply` this repo: for
`apps/api` it treats `local` and `api` as one lambda name and would ship the
local entry.

## First time (once per project)

1. `gcli login`, `gcli project:list`, `gcli project:use <id>`; the id into
   `lambforge.project.json`. The USER runs the login - never ask for a token.
2. `GetProjectEntitlement` (MCP): allowed runtime / builder images, max
   environments, concurrency. Fit the three `lambforge.yaml` files to it.
3. Secret `environment` (MCP `CreateSecretMap` with placeholders; the user
   pastes real values on the dashboard): `MONGO_URI`, `NATS_SERVER_URI`,
   `FIREBASE_PROJECT_ID`, `PLATFORM_ADMIN_EMAIL`.
   NATS: install it in the project first (marketplace plugin; the lambforge
   skill, `clusters.md`) - both API lambdas refuse to start without it.
4. `npm run deploy`. Give the user the `Site:` URL of `web`.
5. Firebase console -> Authentication -> authorized domains: add the site
   host, or Google sign-in answers `auth/unauthorized-domain`.

## CI

`.github/workflows/lambforge-deploy.yml`: on push to `main`, only the lambdas
whose folder changed (`packages/shared` = all). Needs the repository variable
`LAMBFORGE_PROJECT_ID` and the secret `LAMBFORGE_API_TOKEN` (a CI/CD token:
lambda create / deploy / read, environment read / write). Skipped until the
variable exists. `[ci-skip]` in the commit message skips a deploy.

## Rules

- `lambforge.yaml` is the source of truth for route, scaling, secrets and the
  runtime image; its comments carry the operational reasons. A yaml edit
  needs a redeploy.
- The API ships `index.js` built from the entry `API_MODE` selects
  (`npm run deploy:api` / `deploy:subscriptions` set it for build AND deploy).
  A failed build must stop the deploy: the previous artifact would ship.
- Keep `options.bundler.external` equal to what the runtime image provides.
- Never commit `dist/`, `index.js`, `.env`.
- Never say "deployed" without the build finished and a smoke test:

  ```bash
  G=https://functions.lambforge.com/<projectId>/gateway
  curl -s -X POST $G -H 'content-type: application/json' -d '{"query":"{ viewer { role } }"}'
  curl -sI https://<projectId>-web.lambforge.com/        # 200 text/html
  ```
- Changing a lambda that serves traffic: deploy a private `<name>-preview`
  first, test it, then the real one.

## Debug

`gcli lambda:build:log --name <n>` (the `Status:` line), `gcli lambda:log
--name <n>`; MCP `GetLambdaBuildStatus`, `GetLambdaLogs`.
