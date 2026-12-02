import { defer, from, Observable, of, race, throwError, timer } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

import type { IPushSubscriptionInput } from '@introspection/index';

/**
 * This browser and web push: the permission, the subscription, the service
 * worker. Promise APIs wrapped in Observables; the permission is asked ONLY
 * from a click (browsers block - and remember - a prompt nobody asked for).
 */
export type PushState =
  /** no Push API here (old browser; iOS outside the installed app) */
  | 'unsupported'
  /** the deployment has no VAPID key */
  | 'off-server'
  /** the person said no in the browser (only the browser can undo it) */
  | 'blocked'
  /** this browser receives push for this account */
  | 'on'
  /** can be turned on */
  | 'off';

export const pushSupported = (): boolean =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

/** The service worker, or an error that says why there is none. */
const registration = (): Observable<ServiceWorkerRegistration> =>
  race(
    from(navigator.serviceWorker.ready),
    timer(10_000).pipe(
      switchMap(() =>
        throwError(
          () =>
            new Error(
              (window as unknown as { __swError?: string }).__swError ??
                'The service worker is not running (on localhost: localStorage sw-dev = 1).',
            ),
        ),
      ),
    ),
  );

/** The subscription of this browser, if it has one. */
export const currentSubscription = (): Observable<PushSubscription | null> =>
  pushSupported()
    ? registration().pipe(
        switchMap((r) => from(r.pushManager.getSubscription())),
      )
    : of(null);

export const pushState = (publicKey: string): Observable<PushState> => {
  if (!pushSupported()) return of('unsupported');
  if (!publicKey) return of('off-server');
  if (Notification.permission === 'denied') return of('blocked');
  if (Notification.permission !== 'granted') return of('off');
  return currentSubscription().pipe(map((s) => (s ? 'on' : 'off')));
};

const bytes = (base64url: string): Uint8Array<ArrayBuffer> => {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};

/**
 * Ask (from a click), subscribe this browser, answer the subscription in the
 * shape the API saves (`savePushSubscription`).
 */
export const subscribePush = (
  publicKey: string,
): Observable<IPushSubscriptionInput> =>
  defer(() => from(Notification.requestPermission())).pipe(
    switchMap((permission) =>
      permission === 'granted'
        ? registration()
        : throwError(() =>
            Object.assign(new Error('blocked'), { code: 'blocked' }),
          ),
    ),
    switchMap((r) =>
      from(r.pushManager.getSubscription()).pipe(
        switchMap((existing) =>
          existing
            ? of(existing)
            : from(
                r.pushManager.subscribe({
                  userVisibleOnly: true,
                  applicationServerKey: bytes(publicKey),
                }),
              ),
        ),
      ),
    ),
    map((subscription) => {
      const json = subscription.toJSON() as {
        endpoint: string;
        keys?: { p256dh?: string; auth?: string };
      };
      return {
        endpoint: json.endpoint,
        p256dh: json.keys?.p256dh ?? '',
        auth: json.keys?.auth ?? '',
      };
    }),
  );

/** Unsubscribe this browser; answers the endpoint it had (to delete it). */
export const unsubscribePush = (): Observable<string | null> =>
  currentSubscription().pipe(
    switchMap((s) =>
      s ? from(s.unsubscribe()).pipe(map(() => s.endpoint)) : of(null),
    ),
  );
