## 2026-12-02 - repo: A finished, generic starter: platform layers, notifications, PWA, admin, typed store, todos example

**Feature:** repo · **Type:** feat

- The starter now ships the pieces every modern app on Lambforge needs:
  - **API:** a `local` mode, the private `api` (every domain) and the public
    `subscriptions`, all built from one source.
  - **Layers:** database (the `Stores` contract, replica-set reconnect) →
    auth (roles, default-deny maps, an audit map) → audit (`AuditLog`) →
    notifier (outbox, NATS, bell / e-mail / push, preferences).
  - **Domains:** `account` (me, activity, forms, the admin panel), `todos`
    (the example) and `notifications`.
  - **Frontend:** the shell, sign-in with two-step verification, themes,
    branding by environment, English and Bulgarian, a PWA, profile, inbox,
    admin, and backend-defined forms.
  - **Typed store:** `@rxdi/redux-store` 7 (`ofType` narrows,
    `createEffect<State>()`).
  - **Live:** a fresh token on every socket connect, plus catch-up, and
    lists on `AppStore.live`.
  - **Other lambdas:** the scheduler (daily jobs) and the MCP server (tools
    for assistants).
  - **For assistants:** `.mcp.json` (Lambforge + Nx) and the skills
    `prepare-project`, `multi-tenancy` and `notifications`. Every skill and
    doc is generic.
  - The old `notes` example is replaced by `todos`.
- **Test:** `npm run verify` and `npm run e2e:frontend`. The two-lambda
  pipeline needs `E2E_NATS_URI=nats://localhost:4222` and
  `E2E_MONGO_URI=mongodb://localhost:27017` with `npx nx e2e api`.
- **Debug:** `AGENTS.md` Pitfalls (symptom first), and each feature doc's
  Debug section.
- **Verification:**
  - `npm run verify` is green: lint, typecheck, unit tests (shared 23,
    api 27, frontend 27, gateway 14, scheduler 4 / 8) and the API e2e
    (26 passed, 1 skipped: the NATS + MongoDB case).
  - `npm run e2e:frontend`: 49 passed, 1 skipped (desktop-only layout
    check on phone).
