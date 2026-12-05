import { firstValueFrom } from 'rxjs';

// The scheduler's OWN code: the e2e proves the lambda and the API agree on
// the subjects and the answers.
import { type Reports, runJobs } from '../../../scheduler/src/main';

/**
 * The daily jobs are asked over NATS (request / reply) - there is no
 * GraphQL door for them. A case that runs them needs a real NATS:
 *   E2E_NATS_URI=nats://localhost:4222 npm run e2e:api   (`npm run infra`)
 * CI provides one; without it those cases are skipped.
 */
export const JOBS_NATS = process.env.E2E_NATS_URI;
export const withNats = JOBS_NATS ? it : it.skip;

let n = 0;
/**
 * The environment of an API that answers the scheduler: NATS, and subjects
 * of its own - suites run in parallel on one NATS, and a queue group would
 * otherwise hand one suite's request to another suite's API.
 */
export const jobsEnv = (): Record<string, string> =>
  JOBS_NATS
    ? {
        PUBSUB: 'nats',
        NATS_SERVER_URI: JOBS_NATS,
        JOBS_SUBJECT: `e2e.${process.pid}.${++n}.jobs`,
      }
    : {};

/** What the scheduler lambda does once a day, against that API. */
export const runScheduler = (env: Record<string, string>): Promise<Reports> =>
  firstValueFrom(
    runJobs({
      NATS_SERVER_URI: JOBS_NATS,
      JOBS_SUBJECT: env.JOBS_SUBJECT,
    }),
  );
