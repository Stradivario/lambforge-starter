import { Injectable } from '@gapi/core';
import { NatsCall } from '@rxdi/nats';
import { ENVIRONMENT } from '@starter/server';
import { firstValueFrom } from 'rxjs';

import { type JobReport, TodoJobs } from './todos.jobs';

/**
 * The scheduler's daily request, over NATS (request / reply) - not through
 * the gateway: no public door, no service key. ONE pod of `todos` answers
 * it (the queue group); a failure goes back to the scheduler as an error,
 * so its trigger retries (the jobs are idempotent).
 *
 * Without NATS (`PUBSUB=memory`: specs, most e2e) nothing subscribes.
 */
@Injectable()
export class TodoJobsResponder {
  constructor(private jobs: TodoJobs) {}

  /** A Promise: `@NatsCall` awaits its handler (a boundary, AGENTS.md). */
  @NatsCall({
    channel: `${ENVIRONMENT.JOBS_SUBJECT}.daily`,
    timeout: 180000,
    queueGroup: 'starter-todos',
  })
  daily(): Promise<JobReport> {
    return firstValueFrom(this.jobs.runDaily());
  }
}
