---
name: cron-function
description: Build a scheduled (time-triggered), scale-to-zero Lambforge lambda as a new app under apps/ - triggers.time in lambforge.yaml, scaling for a job, idempotency, driving a multi-replica service through a queue tick. USE WHEN something must run on a schedule (reminders, reports, cleanup, syncs, recurring invoices), or when tempted to add setInterval / a timer to the API.
---

# A cron lambda (`apps/<name>`)

A cron job is a plain lambda (skill `plain-lambda-function`) plus a time
trigger and scale-to-zero scaling. Platform reference: the `lambforge` skill
(`events.md`).

## lambforge.yaml differences

```yaml
function:
  network: ['private']          # nothing calls it from outside; the trigger does
  scaleOptions:
    executorType: newdeploy
    minScale: 0                 # a pod starts for the run, is reaped after idleTimeout
    maxScale: 1                 # two runs must not overlap
    concurrency: 1
    functionTimeout: 300        # must exceed the worst-case run
triggers:
  time:
    triggerName: <name>-daily
    cron: '0 6 * * *'           # also '@every 30m', '@weekly', '@monthly'
```

`gcli lambda:create` / `lambda:update` apply the trigger: created, kept when
name + cron match, replaced when they differ (ONE time trigger per lambda).
Keep the block equal to production or the next deploy replaces the live one.

## Rules

- **Every periodic job is its own scheduled lambda** - never `setInterval`
  or a timer inside the API: it runs several replicas, so the job would run
  once per replica.
- No warm pod between runs: nothing survives in memory. State goes to the
  database.
- Idempotent: a run may be retried or fire twice. Record what was done
  (a `lastRunAt` / a per-item marker) and skip it the second time.
- Tunables (retention days, dry run) come from the secret / config, so an
  operator changes them without a deploy.
- A job that needs the API's logic shares it through a workspace package
  (`packages/<name>`), not by calling the public API as a user.
- When the work must run inside a multi-replica service, the cron only
  PUBLISHES a tick to a queue and the service consumes it with competing
  consumers (one replica per tick); make that handler never throw and the
  job idempotent.
- After editing the schedule, scaling or secrets: redeploy.
- Test the job function with a spec (fake clock inputs, the memory
  repository); run it by hand with `gcli lambda:test --name <name>`.
