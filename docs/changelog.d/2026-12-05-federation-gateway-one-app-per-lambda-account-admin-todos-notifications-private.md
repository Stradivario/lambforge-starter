## 2026-12-05 - federation-gateway: One app per lambda: account, admin, todos, notifications (private subgraphs) and subscriptions (the one WebSocket server), the layers in packages/server, apps/api local only; the scheduler asks over NATS

**Feature:** federation-gateway · **Type:** feat

- Every lambda is its own plain `@gapi/core` app (`src/mode.ts` flags,
  imported first; `config.ts` `LambforgeConfig`; `app.module.ts`;
  `main.ts` `Bootstrap(AppModule)`): `apps/account` (account + forms),
  `apps/admin`, `apps/todos`, `apps/notifications` (the outbox listener,
  `NOTIFICATION_DELIVERY=listener`) - private subgraphs, all four in the
  gateway's `subgraphs` - and `apps/subscriptions`, the ONE public
  WebSocket server (the only `@Subscription` resolvers, no database). The
  others only publish (`pubsub.protocol`). No shared bootstrap.
- `packages/server` (`@starter/server`): base, database, auth, audit,
  notifier, live - a folder per layer, ESLint keeps the order. Types two
  apps serve live once there (`Notification`; `Todo` / `TodoChange` +
  `todosChannel` in `live/`).
- `apps/api` is local development only (never deployed): every app's
  module in one process, `NOTIFICATION_DELIVERY=here`. Gone: `API_MODE`,
  `API_DOMAINS`, `src/modes`, the `!switch` yaml, the aliases.
- The scheduler asks `starter.jobs.daily` over NATS (request / reply,
  `apps/todos` `TodoJobsResponder`, queue group): no gateway, no service
  key; `runDailyJobs` / `JobReport` left the schema. SYSTEM keeps the
  service-key door, empty, for a webhook lambda later.
- Deploy: `scripts/deploy-lambdas.mjs` one target per app; CI picks per
  app, deploys nothing for a push that touches no lambda (`skip=true` -
  an empty list means ALL to the script); `npx gcli` (the repo's own)
  everywhere; tests CI gets a NATS service, caches, a pinned runner.
- **Test:** `apps/api/e2e`: each app's own bundle; `auth` ("one app per
  lambda"), `composition.e2e-spec` (types served twice identical, a root
  field in one subgraph), `notification-pipeline` (account -> admin ->
  notifications -> subscriptions over NATS + MongoDB), `todos` (the
  daily job through the scheduler's own code over NATS).
- **Debug:** `ServiceNotFoundError: Service 'mailer'` at an app's start ->
  the app uses the notifier without `NotifierModule.forRoot` in its
  AppModule. A daily-job case skipped -> no `E2E_NATS_URI`.
- **Verification:** `npm run lint`, `typecheck`, `test` green;
  `E2E_NATS_URI=nats://localhost:4222 E2E_MONGO_URI=mongodb://localhost:27017`
  API e2e 28/28; `npm run introspect` removed only `runDailyJobs` /
  `JobReport`.
