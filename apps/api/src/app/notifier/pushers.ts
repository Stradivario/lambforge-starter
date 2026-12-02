import type { PushPayload } from '@starter/shared';
import { defer, Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import * as webpush from 'web-push';

import type { Pusher, PushResult, PushTarget } from './notifier.tokens';

/** No VAPID keys (development, specs): push is off, nothing is sent. */
export class NoPusher implements Pusher {
  readonly publicKey = '';

  send(target: PushTarget, payload: PushPayload): Observable<PushResult> {
    console.log(
      `[push] (off, no VAPID keys) ${target.endpoint.slice(0, 40)}...: ${payload.title}`,
    );
    return of('off' as const);
  }
}

/**
 * Web push with VAPID (`web-push` 3.x - 4.x is ESM-only and breaks the
 * CommonJS bundle). A 404 / 410 answer = the browser dropped the
 * subscription: the caller deletes it.
 */
export class WebPusher implements Pusher {
  constructor(
    readonly publicKey: string,
    privateKey: string,
    subject: string,
  ) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
  }

  send(target: PushTarget, payload: PushPayload): Observable<PushResult> {
    return defer(() =>
      webpush.sendNotification(
        {
          endpoint: target.endpoint,
          keys: { p256dh: target.p256dh, auth: target.auth },
        },
        JSON.stringify(payload),
        {
          TTL: 24 * 3600,
          topic: payload.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32),
        },
      ),
    ).pipe(
      map(() => 'sent' as const),
      catchError((e: { statusCode?: number; message?: string }) => {
        if (e.statusCode === 404 || e.statusCode === 410)
          return of('gone' as const);
        console.error(
          `[push] ${target.endpoint.slice(0, 40)}... failed:`,
          e.statusCode ?? '',
          e.message,
        );
        return of('failed' as const);
      }),
    );
  }
}
