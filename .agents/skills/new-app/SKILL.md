---
name: new-app
description: Turn this starter into a real application - rename the scope and display name, connect a Lambforge project, create the secret, first deploy, replace the notes example with the app's first domain, add another lambda (a second API subgraph, a REST webhook, a cron job, an MCP server). USE WHEN starting a new product from this repo, right after cloning it, or when adding a new app under apps/.
---

# From starter to app

## Day one

```bash
git clone <this repo> my-app && cd my-app
node tools/setup/rename.mjs my-app "My App"   # scope @my-app/*, title, db name
npm install
cp apps/api/.env.example apps/api/.env
npm run infra                                 # NATS on :4222 (docker)
npm run build:shared
npm start                                     # api :9000 + web :1234
npm run verify && npm run e2e:frontend        # everything green before changing anything
```

Then: project id into `lambforge.project.json`, NATS in the project, the
`environment` secret,
`npm run deploy` (skill `deploy`), the site host into Firebase's authorized
domains. Your own Firebase project: `FIREBASE_*` at build time (frontend) and
`FIREBASE_PROJECT_ID` in the secret (skill `auth-permissions`).

## Shape the product before the code

1. Write `docs/features/<feature>.md` for the first domain: who uses it, the
   entities, who may see what (owner? a tenant such as a company with
   members?), the screens.
2. Decide the tenant model early. `notes` is owner-scoped (`ownerId`). An
   app where several users share data needs a tenant entity + membership and
   a permission validator that checks membership on every tenant-scoped
   resolver (skill `auth-permissions`). Retrofitting it is the expensive path.
3. One feature at a time, end to end (skill `add-feature`), then delete the
   `notes` example: its API module, shared rules, documents, frontend folder,
   permission entries, specs, the mock cases, `docs/features/notes.md`, and
   its entries in the alias / ESLint lists. `npm run verify` tells you what
   is left.

## Add another lambda (`apps/<name>`)

Every lambda is an app with its own `lambforge.yaml`, `build.sh`,
`package.json`, `project.json` (targets `build`, `lint`, `typecheck`, `test`,
`deploy`), `eslint.config.mjs` and `jest.config.cjs`. Add it to `TARGETS` in
`scripts/deploy-lambdas.mjs` and to the path filter of
`.github/workflows/lambforge-deploy.yml`. `npx gcli validate` checks the yaml.

| Need | Copy | Notes |
|---|---|---|
| A second API domain / team | `apps/api` | new name + route, add the route to the gateway's `subgraphs` (skill `federation-gateway`) |
| Webhook, upload, any REST endpoint | skill `plain-lambda-function` | public, verifies its caller itself |
| Something on a schedule | skill `cron-function` | never a timer inside the API (it has several replicas) |
| The API as tools for AI agents | a yaml-only lambda with `mcp: true`, `mcpGraph: gateway` | the `lambforge` skill, `mcp-servers.md` |

Share code between lambdas through `packages/shared` (pure) or a new
`packages/<name>` (`npx nx g @nx/js:lib packages/<name>`, skill `nx-generate`).

## Keep it true

Docs-driven, every change: a changelog fragment, the feature doc, and the
skill / AGENTS.md line that changed (skill `changelog`).
