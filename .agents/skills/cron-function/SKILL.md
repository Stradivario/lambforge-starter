---
name: cron-function
description: Scheduled work - the daily `scheduler` lambda (time trigger -> `runDailyJobs` through the gateway with the service key), adding a job to it, or a new time-triggered scale-to-zero lambda under apps/ (triggers.time in lambforge.yaml, scaling for a job, idempotency, a queue tick for multi-replica work). USE WHEN something must run on a schedule (reminders, reports, cleanup, syncs), or when tempted to add setInterval / a timer to the API.
---

# Scheduled work

Platform reference: the `lambforge` skill (`events.md`).

## What exists: `apps/scheduler`

A plain lambda (skill `plain-lambda-function`) with a time trigger
(`triggers.time`: `daily`, `0 5 * * *`). It holds no logic and no database
access: `src/main.ts` reads `GATEWAY_URL` + `SERVICE_KEY` from the
`environment` secret and POSTs `mutation RunDailyJobs { runDailyJobs { date
reminders redelivered } }` to the gateway with `x-service-key`. The gateway
turns the key into `{ system: true }`; the SYSTEM permission map allows
`runDailyJobs` and nothing else.

`runDailyJobs` (`apps/api/src/app/todos/todos.jobs.ts`, `TodoJobs.runDaily`)
reminds people of due todos (`TODOS_DUE`, once a day per person: the
`remindedOn` marker) and sweeps the notification outbox.

## Add a daily job (the usual case)

1. The work in the API, in the domain that owns the data: an
   `@Injectable` `<domain>.jobs.ts` method returning an Observable, idempotent.
2. Call it from `runDaily` (or a new SYSTEM mutation + an entry in
   `permissions/system.ts`, `MUTATION_AUDIT` with `{ none: '...' }`, and
   `permissions.spec.ts`, which pins what SYSTEM reaches).
3. A new count in the report: the field in `JobReportType` + the selection
   in `RUN_DAILY_JOBS` and `JobReport` of `apps/scheduler/src/main.ts`.
4. An e2e case on the `local` entry with `SERVICE_KEY` and `FIXED_TODAY`
   (`todos.e2e-spec.ts`, "the daily job...": run twice, the second changes
   nothing).

When the `todos` example goes, the jobs move with your first domain; keep
the outbox sweep (`NotificationDispatcher.sweep()`).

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

Copy `apps/scheduler` (it calls one SYSTEM mutation), add it to `TARGETS` in
`scripts/deploy-lambdas.mjs` and the path filter of
`.github/workflows/lambforge-deploy.yml`. `lambda:create` / `lambda:update`
apply the trigger: kept when name + cron match, replaced otherwise (ONE
time trigger per lambda).

## Rules

- **Never `setInterval` or a timer inside the API**: it runs several
  replicas, the job would run once per replica.
- No warm pod between runs: state goes to the database.
- Idempotent: a run may be retried or fire twice. Record what was done (a
  per-item marker like `remindedOn`) and skip it the second time.
- The clock the API reads is `today()` / `now()` (`app.constants.ts`);
  `FIXED_TODAY` freezes it in e2e.
- Tunables (`REMINDER_DAYS`) come from the secret: an operator changes them
  without a deploy (a secret change restarts the lambdas by itself).
- Multi-replica work: the cron only publishes a tick to a queue; competing
  consumers handle it once.

## Test / debug

Specs: `apps/scheduler/src/main.spec.ts` (a fake `fetch`). By hand:
`npx gcli lambda:test --name scheduler` -> `{ date, reminders, redelivered }`.

| Symptom | Cause |
|---|---|
| `the environment secret needs GATEWAY_URL and SERVICE_KEY` | missing in the secret |
| `Sign in required` / `Not allowed` | `SERVICE_KEY` differs between gateway and scheduler, or the mutation is not in `permissions/system.ts` |
| A reminder sent twice a day | the job does not record its marker before / with the notice |
