---
name: cron-function
description: Scheduled work - the daily `scheduler` lambda (time trigger -> a NATS request / reply `starter.jobs.daily` answered by a responder in the app that owns the data; no gateway, no service key), adding a job to it, or a new time-triggered scale-to-zero lambda under apps/ (triggers.time in lambforge.yaml, scaling for a job, idempotency, a queue tick for multi-replica work). USE WHEN something must run on a schedule (reminders, reports, cleanup, syncs), or when tempted to add setInterval / a timer to the API.
---

# Scheduled work

Platform reference: the `lambforge` skill (`events.md`).

## What exists: `apps/scheduler`

A plain lambda (skill `plain-lambda-function`) with a time trigger
(`triggers.time`: `daily`, `0 5 * * *`). It holds no logic and no database
access: `src/main.ts` reads `NATS_SERVER_URI` from the `environment`
secret, connects with `@rxdi/nats` and ASKS each job in `JOBS` over NATS
request / reply (`<JOBS_SUBJECT>.<name>`, default `starter.jobs.daily`),
in order, then closes. No gateway, no service key: the request never leaves
the project. A failure answers 500 and the trigger retries.

`apps/todos/src/todos/todos.jobs.responder.ts` (`TodoJobsResponder`,
`@NatsCall` on `<JOBS_SUBJECT>.daily` with the queue group `starter-todos`:
ONE pod answers) runs `TodoJobs.runDaily` (`todos.jobs.ts`): reminds people
of due todos (`TODOS_DUE`, once a day per person: the `remindedOn` marker)
and sweeps the notification outbox. Without NATS (`PUBSUB=memory`) nothing
subscribes.

## Add a daily job (the usual case)

1. The work in the app that owns the data: an `@Injectable`
   `<domain>.jobs.ts` method returning an Observable, idempotent.
2. A responder in that app (copy `todos.jobs.responder.ts`): `@NatsCall`
   with `channel` = `<JOBS_SUBJECT>.<name>` (from `ENVIRONMENT`), a
   `timeout` and a `queueGroup` (`starter-<app>`), returning
   `firstValueFrom(...)` (a Promise:
   `@NatsCall` awaits its handler - a boundary). Listed in the domain
   module's providers. Or add the work to an existing job (`runDaily`).
3. A line in `JOBS` of `apps/scheduler/src/main.ts` (name + timeout, all
   within `functionTimeout` 300 s) and its report shape in `Reports`
   (kept equal to what the responder answers); `main.spec.ts`.
4. An e2e case with a real NATS (`apps/api/e2e/support/jobs.ts`:
   `withNats` - skipped without `E2E_NATS_URI` -, `jobsEnv()` gives the API
   its own `JOBS_SUBJECT`, `runScheduler(env)` runs the scheduler's OWN
   code) and `FIXED_TODAY` (`todos.e2e-spec.ts`, "the daily job...": run
   twice, the second changes nothing).

When the `todos` example goes, the jobs and the responder move with your
first domain; keep the outbox sweep (`NotificationDispatcher.sweep()`).

## A new scheduled lambda (another schedule)

```yaml
function:
  network: ['private']          # nothing calls it from outside; the trigger does
  secrets: ['environment']
  scaleOptions:
    executorType: newdeploy
    minScale: 0                 # a pod starts for the run, reaped after idleTimeout
    maxScale: 1                 # two runs must not overlap
    concurrency: 1
    functionTimeout: 300        # must exceed the worst-case run
triggers:
  time:
    triggerName: hourly
    cron: '0 * * * *'           # also '@every 30m', '@weekly'
```

Copy `apps/scheduler` (it asks NATS subjects), add it to `TARGETS` in
`scripts/deploy-lambdas.mjs` and a pick line in
`.github/workflows/lambforge-deploy.yml`. `lambda:create` / `lambda:update`
apply the trigger: kept when name + cron match, replaced otherwise (ONE
time trigger per lambda).

## Rules

- **Never `setInterval` or a timer inside an app**: it runs several
  replicas, the job would run once per replica.
- No warm pod between runs: state goes to the database.
- Idempotent: a run may be retried or fire twice. Record what was done (a
  per-item marker like `remindedOn`) and skip it the second time.
- The clock the apps read is `today()` / `now()`
  (`packages/server/src/base/constants.ts`);
  `FIXED_TODAY` freezes it in e2e.
- Tunables (`REMINDER_DAYS`) come from the secret: an operator changes them
  without a deploy (a secret change restarts the lambdas by itself).
- Multi-replica work: the cron only publishes a tick to a queue; competing
  consumers handle it once.

## Test / debug

Specs: `apps/scheduler/src/main.spec.ts` (a fake NATS bus). The API e2e
runs the scheduler's own `runJobs` against the built API over a real NATS
(`E2E_NATS_URI=nats://localhost:4222 npm run e2e:api`, `npm run infra`;
CI's tests workflow has a NATS service). Deployed, the scheduler is
private: `gcli lambda:test` cannot run it - read the `[scheduler]` log
after the trigger's time (`npx gcli lambda:log --name scheduler`).

| Symptom | Cause |
|---|---|
| `the environment secret needs NATS_SERVER_URI` | missing in the secret |
| 500 `no responders` (503) | the app with the responder is not up, or on another NATS (`NATS_SERVER_URI`) |
| 500 `NATS client is not connected` | the scheduler pod cannot reach `NATS_SERVER_URI` |
| The daily-job e2e case is skipped | no `E2E_NATS_URI` |
| A reminder sent twice a day | the job does not record its marker before / with the notice |
