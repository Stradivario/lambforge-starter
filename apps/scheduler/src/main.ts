import { NatsClientService, NatsLoggerService } from '@rxdi/nats';
import { defer, firstValueFrom, from, Observable, of, throwError } from 'rxjs';
import {
  catchError,
  concatMap,
  finalize,
  map,
  reduce,
  switchMap,
  tap,
} from 'rxjs/operators';

import type { LambdaContext } from './context';

/**
 * Fired by the time trigger in lambforge.yaml (daily). It only ASKS, over
 * NATS (request / reply) inside the project - no gateway, no service key:
 *
 *   `<JOBS_SUBJECT>.daily` -> the `todos` subgraph (TodoJobsResponder):
 *   people reminded of their due todos, the outbox's leftovers delivered
 *
 * A new job: a responder in the app that owns the data + a line in JOBS.
 * One pod of each answers (queue groups). The jobs are idempotent: a
 * failure answers 500, the trigger retries, nothing is done twice. No
 * database access, no code shared with the API: only the subjects and the
 * shape of the answers (kept equal to apps/api - the API e2e runs THIS
 * code against the real API).
 */
export const JOBS_SUBJECT = 'starter.jobs';

/** The jobs, in order, with how long each may take (within functionTimeout 300 s). */
export const JOBS = [{ name: 'daily', timeout: 180_000 }] as const;
export type JobName = (typeof JOBS)[number]['name'];

export interface JobReport {
  date: string;
  reminders: number;
  redelivered: number;
}

export interface Reports {
  daily: JobReport;
}

export interface Settings {
  NATS_SERVER_URI?: string;
  /** Only tests change it (an API of their own on a shared NATS). */
  JOBS_SUBJECT?: string;
}

/** What the scheduler needs of a NATS client (a fake in the spec). */
export interface Bus {
  request(subject: string, data: object, timeout: number): Promise<unknown>;
  close(): Promise<void>;
}
export type Connect = (servers: string[], name: string) => Promise<Bus>;

/**
 * The same client the API uses (`@rxdi/nats`), without the DI container
 * this plain lambda does not have. `request()` turns a failure of the
 * remote handler into an error (`NatsHandlerError`); not connected -> it
 * throws "NATS client is not connected" (the reason is logged).
 */
export const natsBus: Connect = (servers, name) => {
  const client = new NatsClientService(
    { servers, name },
    new NatsLoggerService(false),
  );
  return client.connect().then(() => client);
};

const ask = <T>(bus: Bus, subject: string, timeout: number): Observable<T> =>
  defer(() => bus.request(subject, {}, timeout)).pipe(
    map((answer) => {
      if (!answer) throw new Error(`${subject}: no report`);
      return answer as T;
    }),
  );

/** Connect, ask every job in order, close - whatever happened. */
export function runJobs(
  settings: Settings,
  connectTo: Connect = natsBus,
): Observable<Reports> {
  const servers = settings.NATS_SERVER_URI?.trim();
  if (!servers) {
    return throwError(
      () => new Error('the `environment` secret needs NATS_SERVER_URI'),
    );
  }
  const prefix = settings.JOBS_SUBJECT?.trim() || JOBS_SUBJECT;
  return defer(() => connectTo([servers], 'starter-scheduler')).pipe(
    switchMap((bus) =>
      from(JOBS).pipe(
        concatMap((job) =>
          ask<Reports[JobName]>(bus, `${prefix}.${job.name}`, job.timeout).pipe(
            map((report) => [job.name, report] as const),
          ),
        ),
        reduce(
          (out, [name, report]) => ({ ...out, [name]: report }),
          {} as Partial<Reports>,
        ),
        map((out) => out as Reports),
        finalize(() => void bus.close().catch(() => undefined)),
      ),
    ),
  );
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

/** The runtime awaits a Promise: convert at the very end (RxJS first). */
export default function (context: LambdaContext) {
  return firstValueFrom(
    defer(() => context.getSecret<Settings>('environment')).pipe(
      switchMap((settings) => runJobs(settings)),
      tap(({ daily }) =>
        console.log(
          `[scheduler] ${daily.date}: ${daily.reminders} reminders, ${daily.redelivered} redelivered`,
        ),
      ),
      map((reports) => ({
        status: 200,
        body: { ok: true, ...reports },
        headers: JSON_HEADERS,
      })),
      // 500 = the trigger retries (up to 10 times); the jobs are idempotent
      catchError((e: Error) => {
        console.error('[scheduler] failed:', e.message);
        return of({
          status: 500,
          body: { ok: false, error: e.message },
          headers: JSON_HEADERS,
        });
      }),
    ),
  );
}
