## 2026-12-05 - repo: Docs follow one app per lambda: AGENTS.md, the skills, the handbook and the feature docs describe the apps, packages/server, the one WebSocket app, apps/api local only and the NATS daily job

**Feature:** repo · **Type:** feat

- AGENTS.md: the Stack and box tables list the apps, `packages/server`,
  `apps/subscriptions` and the local-only `apps/api`; the principles "One
  app = one lambda, in the framework's own shape" and "Apps never import
  each other"; `npx gcli` everywhere; new pitfalls (a missing
  `NotifierModule.forRoot`, a type two subgraphs serve that differs, a
  skipped daily-job case, `npm install` for a new app, the CI lockfile).
- Skills rewritten: subscriptions, federation-gateway, deploy,
  add-feature ("a new domain = a new app"), new-app, code-structure,
  cron-function (a job = a NATS responder + a line in JOBS),
  auth-permissions (SYSTEM: an empty door), notifications, testing; small
  edits in a dozen more. Handbook 01 / 02 / 04 / 05 and the feature docs.
- Config and comments: the deploy workflow also starts on
  `packages/server/**`; the scheduler / gateway yaml and the gateway's
  comments no longer speak of `api` or the scheduler's service key; each
  new app has a `.gignore`.
- **Test:** docs only - `grep -rnE "API_MODE|src/modes|main\.api|runDailyJobs" AGENTS.md .agents docs/features docs/handbook` finds nothing.
- **Debug:** a doc names a missing file -> the moved paths in the
  federation-gateway fragment of the same day.
- **Verification:** `npm run lint`, `node scripts/changelog.mjs check`.
