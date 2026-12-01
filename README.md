# Lambforge starter

A complete, deployable [Lambforge](https://lambforge.com) application in one
Nx monorepo - clone it, rename it, build your product on top.

| | |
|---|---|
| `apps/api` | GraphQL API (`@gapi/core`): a private federation subgraph, plus a public WebSocket lambda for subscriptions built from the same source |
| `apps/gateway` | Federation gateway: verifies the sign-in token at the edge |
| `apps/frontend` | Web app: Lit web components, a store, typed GraphQL, Parcel |
| `packages/shared` | Generated API types + rules both sides run |

It comes with sign-in (Firebase), role-based permissions (default deny),
live updates (GraphQL subscriptions over NATS), a worked example feature
(`notes`), Jest specs, an API e2e suite against the
built bundle, Playwright browser tests, ESLint with module boundaries, CI and
a one-command deploy.

## Start

Node 24+, npm 11+.

```bash
node tools/setup/rename.mjs my-app "My App"   # optional: your scope and title
npm install
cp apps/api/.env.example apps/api/.env
npm run infra            # NATS on :4222, needs docker
npm run build:shared
npm start
```

- Web app: http://localhost:1234
- API: http://localhost:9000/graphql (playground: http://localhost:9000/altair)

Notes are kept in memory until you set `PERSISTENCE=mongo` and `MONGO_URI`
in `apps/api/.env`. No docker? Set `PUBSUB=memory` there and skip
`npm run infra` - one local process then delivers its own events.

## Check

```bash
npm run verify          # lint, type check, unit specs, API e2e, changelog check
npm run e2e:frontend    # browser tests (first time: npx playwright install chromium)
```

## Deploy to Lambforge

```bash
npx @gapi/gcli login                    # opens the browser
npx @gapi/gcli project:list
npx @gapi/gcli project:use <projectId>  # and put the id in lambforge.project.json
```

Install NATS in the project (marketplace plugin) and create a secret named
`environment` (dashboard -> Secrets) with `MONGO_URI`, `NATS_SERVER_URI`
(`nats://nats.<projectId>.svc.cluster.local:4222`), and optionally
`FIREBASE_PROJECT_ID` and `PLATFORM_ADMIN_EMAIL`, then:

```bash
npm run deploy
```

It deploys `api`, `api-subscriptions`, `gateway` and `web`, waits for each build and prints the
site's address. Details, CI and troubleshooting:
[`docs/features/deployment.md`](docs/features/deployment.md).

## Build your app

Read [`AGENTS.md`](AGENTS.md) (the guide for people and AI agents alike),
then [`docs/handbook/`](docs/handbook/README.md). To add your first feature,
copy `notes` - the steps are in `.agents/skills/add-feature/SKILL.md`.

Working with an AI agent: `AGENTS.md` and the skills in `.agents/skills/`
(Claude Code loads them from `.claude/skills`) carry the patterns of this
repo; the Lambforge platform skill is installed once per machine
(https://lambforge.com/skills).
