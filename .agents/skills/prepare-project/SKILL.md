---
name: prepare-project
description: Bring a fresh clone of this starter up on this machine - Node from .nvmrc, npm install, the .env, the shared package, the generated types, NATS (or in-memory pub/sub), the dev servers, `npm run verify`; then the optional next steps (rename the app, connect the Lambforge MCP and skills, a Lambforge project, the first deploy). USE WHEN someone says "prepare the project", "set it up", "get it running", "spin it up", or right after cloning; also when `npm start` / `npm run verify` fails on a new machine.
---

# Prepare the project

Do the steps in order, run each command yourself, read its output, and stop
at the first real failure (fix it, or tell the person what they must do).
Never ask for a token and never read `~/.graphql-server/`.

## 1. Node and npm

- `cat .nvmrc` is the Node version. `node -v` must match its major version.
  Different: `nvm install && nvm use` (or `fnm use`, `volta install node@<v>`).
  No version manager: tell the person to install that Node and stop.
- npm comes with Node (npm workspaces: ONE `npm install` at the root).

## 2. Install and configure

```bash
npm install                                   # every app and package
cp -n apps/api/.env.example apps/api/.env     # local settings (never committed)
npm run build:shared                          # the apps import packages/shared's dist/
```

`apps/api/.env` works as is for local development: in-memory data
(`PERSISTENCE=memory`). For live events across processes it needs NATS:
`npm run infra` (Docker: NATS on :4222). No Docker: set `PUBSUB=memory` in
`apps/api/.env` - one process, everything still live.

`npm install` warns about `allow-scripts`: harmless, nothing needs them.

## 3. Run it

```bash
npm start            # api :9000 (every app's module, + /altair playground) and web :1234
```

Run it in the background and wait for `[api] local: every app in one process, http://localhost:9000/graphql`
and Parcel's `Server running at http://localhost:1234`. Check:
`curl -s -X POST localhost:9000/graphql -H 'content-type: application/json' -d '{"query":"{ viewer { role } }"}'`
answers `{"data":{"viewer":{"role":"GUEST"}}}`. Open http://localhost:1234 -
the sign-in card (the Lambforge accounts project: Google or e-mail).

A port is taken (another app on :9000 / :1234)? Stop it, or run the API with
`GRAPHQL_API_PORT=<port>`; the browser tests take `E2E_PORT=<port>`.

## 4. Verify

```bash
npm run verify        # lint + typecheck + unit + API e2e + changelog check
npm run e2e:frontend  # Playwright, GraphQL mocked (needs: npx playwright install chromium)
```

Both green = the project is ready. Report what you ran and the result.

## 5. Make it theirs (ask before each - they change files or the cloud)

1. **Rename**: `node tools/setup/rename.mjs <name> "<Display name>"` (scope
   `@<name>/*`, the title, the database name), then `npm install` and
   `npm run verify`.
2. **Lambforge for the assistant** (once per machine, user scope):
   ```bash
   npm i -g @gapi/gcli && gcli login         # the person approves in the browser
   mkdir -p ~/.claude/skills/lambforge && cd ~/.claude/skills/lambforge
   for f in $(curl -fsSL https://lambforge.com/skills/files.txt); do curl -fsSLO "https://lambforge.com/skills/$f"; done
   cp platform.md SKILL.md
   ```
   The repo's `.mcp.json` already declares the Lambforge MCP server
   (`npx gcli mcp:start`) and Nx's; Claude Code asks to enable them on start.
   Elsewhere: `claude mcp add --scope user lambforge -- gcli mcp:start`.
   Only a `LambforgeLogin` tool listed = not logged in: call it, give the
   person the link and code, then reconnect (`/mcp`).
3. **A Lambforge project**: `gcli project:list`, then
   `gcli project:use <projectId>` and put the id in `lambforge.project.json`.
   First deploy: skill `deploy` (MongoDB + NATS plugins, the `environment`
   secret, `npm run deploy`).
4. **First feature**: skill `new-app` (replace the todos example), then
   `add-feature`.

## Debug

- `Cannot find module '@starter/shared'` / stale types -> `npm run build:shared`
  (after a schema change: API running, `npm run introspect`, then build:shared).
- The API exits with a NATS timeout -> `npm run infra`, or `PUBSUB=memory`.
- Parcel `Expression expected` at a decorator -> the root tsconfig lost
  `experimentalDecorators`; a stale build -> `npx nx clean frontend`.
- Playwright `Executable doesn't exist` -> `npx playwright install chromium`.
- `NX The workspace is out of sync` -> `npx nx sync`.
