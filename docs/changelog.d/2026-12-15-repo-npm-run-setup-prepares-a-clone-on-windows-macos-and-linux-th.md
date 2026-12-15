## 2026-12-15 - repo: npm run setup prepares a clone on Windows, macOS and Linux; the local API defaults to in-process pub/sub (PUBSUB=memory)

**Feature:** repo · **Type:** tooling

- `npm run setup` (`tools/setup/setup.mjs`, plain Node, Windows / macOS /
  Linux): checks Node against `.nvmrc`, `npm install` (`--skip-install`),
  writes `apps/api/.env` from `.env.example` only when missing, builds
  `packages/shared`, looks for docker / `nats-server`, prints what to run
  next (`--check` changes nothing).
- `apps/api/.env.example`: `PUBSUB=memory` - the local API is one process,
  live events go through the in-process pub/sub; NATS only for the
  scheduler as its own process and the cross-lambda e2e cases.
- README, `prepare-project` and `new-app` skills, AGENTS.md (commands,
  the NATS pitfall) say so.
- Shared with lambforge-starter-simple (`starter-sync.json`): the generic half belongs there too - `npm run sync:check` lists the drift.
- **Test:** `node tools/setup/setup.mjs --skip-install` on a clone without
  `apps/api/.env`: six steps, no `xx`; `npm start` answers
  `{ viewer { role } }` without NATS.
- **Debug:** `xx` lines in the setup output; a NATS timeout at start =
  `PUBSUB=nats` in an old `.env`.
- **Verification:** `node tools/setup/setup.mjs --skip-install` ran clean.
