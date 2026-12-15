# Lambforge starter

A complete, deployable [Lambforge](https://lambforge.com) application in one
Nx monorepo - clone it, rename it, replace the example domain with yours.

## What you get

| | |
|---|---|
| `apps/account`, `admin`, `todos`, `notifications` | The GraphQL API (`@gapi/core`, `@rxdi` DI, RxJS-first): one app per lambda, each a private federation subgraph |
| `apps/subscriptions` | The one public WebSocket lambda: live updates over NATS |
| `apps/api` | Local development only: every app's module in one process on :9000, and the API e2e suite |
| `packages/server` | The layers the API apps stand on: database, auth, audit, notifier... |
| `apps/gateway` | Federation gateway: verifies the sign-in token at the edge |
| `apps/scheduler` | A daily cron lambda: asks for the reminders and the outbox sweep over NATS |
| `apps/mcp` | An MCP server: your app as tools for an AI assistant (yaml only) |
| `apps/frontend` | Web app and installable PWA: Lit web components, a store per feature, typed GraphQL, Parcel |
| `packages/shared` | Generated API types + the rules both sides run |

Built in:

- **Sign-in** with Firebase (Google, e-mail + password, two-step
  verification); roles GUEST / USER / ADMIN / SYSTEM; default-deny
  permission maps; every record owned by a person.
- **An example domain, `todos`**, end to end: CRUD, a backend-defined form
  validated on both sides, live changes on every device, a daily reminder,
  MCP tools, specs and e2e - the pattern to copy, then delete.
- **Notifications**: an outbox and dispatcher, the bell (live), an inbox,
  e-mail (Resend), web push (VAPID), per-category settings.
- **Live updates**: GraphQL subscriptions over NATS, fresh token per socket,
  catch-up after a reconnect.
- **An audit trail** every mutation must feed (a spec enforces it).
- **A platform admin panel**: people, the notification outbox with
  redelivery, activity, announcements.
- **Backend-defined forms**, **two languages** (English, Bulgarian),
  **themes and branding by configuration**, **a PWA** (offline page, push,
  install).
- **Tests**: Jest unit specs, an API e2e suite against the built bundles,
  Playwright browser tests (mocked API) and a live suite; ESLint with module
  boundaries; CI; a one-command deploy.

## Requirements

- Node from [`.nvmrc`](.nvmrc) (24; `nvm use`), npm 11+.
- Nothing else for the local API: it runs in one process with in-memory
  data and pub/sub (`PUBSUB=memory`, the default of `apps/api/.env.example`).
  NATS (Docker `npm run infra`, or the `nats-server` binary) only for the
  scheduler as its own process and the cross-lambda API e2e cases.

## Start

```bash
npm run setup            # Windows / macOS / Linux: Node check, npm install, apps/api/.env, build:shared, looks for NATS
npm start                # api :9000 (every app in one process) and web :1234
```

By hand, the same: `npm install`, `cp apps/api/.env.example apps/api/.env`,
`npm run build:shared`.

- Web app: http://localhost:1234
- API: http://localhost:9000/graphql (playground: http://localhost:9000/altair,
  the schema as a graph: http://localhost:9000/voyager)

Data is kept in memory until you set `PERSISTENCE=mongo` and `MONGO_URI` in
`apps/api/.env` (`docker compose --profile mongo up -d` starts a MongoDB).

**With an AI assistant:** open the repo and say "prepare the project" - the
`prepare-project` skill runs these steps and checks each one.

## Check

```bash
npm run verify          # lint, type check, unit specs, API e2e, changelog check
npm run e2e:frontend    # browser tests (first time: npx playwright install chromium)
```

## Make it yours

```bash
node tools/setup/rename.mjs my-app "My App"   # npm scope @my-app/*, display name, database name
npm install && npm run verify
```

`--dry-run` lists the files first. Then replace the `todos` domain with your
first one: [`docs/features/todos.md`](docs/features/todos.md), "How to
replace it", and skill `add-feature`.

## Deploy to Lambforge

1. `npx gcli login`, `npx gcli project:list`, and put your
   project id into [`lambforge.project.json`](lambforge.project.json).
2. Install NATS (marketplace plugin) and MongoDB (plugin or Atlas) in the
   project.
3. Create the secret `environment` with at least `MONGO_URI`,
   `NATS_SERVER_URI`, `FIREBASE_PROJECT_ID`, `APP_URL` (optional: e-mail,
   push, admins, `SERVICE_KEY`).
4. `npm run deploy` - nine lambdas, one app each (`account`, `admin`,
   `todos`, `notifications`, `subscriptions`, `gateway`, `scheduler`,
   `mcp`, `web`), in order, each build awaited; it prints the addresses.

Details, CI and troubleshooting: [`docs/features/deployment.md`](docs/features/deployment.md).

## Docs

- [`AGENTS.md`](AGENTS.md) - the guide for people and AI agents alike;
  skills in `.agents/skills/` (Claude Code loads them from `.claude/skills`).
- [`docs/handbook/`](docs/handbook/README.md) - how it is built.
- [`docs/features/`](docs/features/README.md) - every feature's current state.
- `node scripts/changelog.mjs render --feature <slug>` - a feature's history.

The Lambforge platform skill is installed once per machine
(https://lambforge.com/skills).
