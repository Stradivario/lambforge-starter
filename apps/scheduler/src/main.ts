import { defer, firstValueFrom, Observable, of, throwError } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';

import type { LambdaContext } from './context';

/**
 * Fired by the time trigger in lambforge.yaml (daily). It only asks: the
 * API does the jobs (`runDailyJobs`), and they are idempotent.
 *
 * It calls the API the way every client does - through the gateway - with
 * the service key as its identity. No database access, no shared code with
 * the API: this lambda keeps working whatever the domains change inside.
 */
export const RUN_DAILY_JOBS =
  'mutation RunDailyJobs { runDailyJobs { date reminders redelivered } }';

/** What `runDailyJobs` answers (the API's JobReport). */
export interface JobReport {
  date: string;
  reminders: number;
  redelivered: number;
}

interface Settings {
  GATEWAY_URL?: string;
  SERVICE_KEY?: string;
}

type Fetch = typeof fetch;

export function runDailyJobs(
  settings: Settings,
  request: Fetch = fetch,
): Observable<JobReport> {
  const url = settings.GATEWAY_URL?.trim();
  const key = settings.SERVICE_KEY?.trim();
  if (!url || !key) {
    return throwError(
      () =>
        new Error('the `environment` secret needs GATEWAY_URL and SERVICE_KEY'),
    );
  }
  return defer(() =>
    request(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-service-key': key },
      body: JSON.stringify({ query: RUN_DAILY_JOBS }),
    }),
  ).pipe(
    switchMap((response) =>
      defer(() => response.json()).pipe(
        map(
          (body: {
            data?: { runDailyJobs?: JobReport };
            errors?: { message: string }[];
          }) => {
            // GraphQL errors arrive with HTTP 200
            if (body.errors?.length) throw new Error(body.errors[0].message);
            if (!body.data?.runDailyJobs) {
              throw new Error(
                `the gateway answered ${response.status} without a report`,
              );
            }
            return body.data.runDailyJobs;
          },
        ),
      ),
    ),
  );
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

/** The runtime awaits a Promise: convert at the very end (RxJS first). */
export default function (context: LambdaContext) {
  return firstValueFrom(
    defer(() => context.getSecret<Settings>('environment')).pipe(
      switchMap((settings) => runDailyJobs(settings)),
      tap((report) =>
        console.log(
          `[scheduler] ${report.date}: ${report.reminders} reminders, ${report.redelivered} redelivered`,
        ),
      ),
      map((report) => ({
        status: 200,
        body: { ok: true, ...report },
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
