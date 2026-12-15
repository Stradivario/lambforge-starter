import { Inject, Injectable } from '@rxdi/core';
import { createEffect, ofType } from '@rxdi/redux-store';
import { defer, EMPTY, fromEvent, merge, of, timer } from 'rxjs';
import {
  catchError,
  distinctUntilChanged,
  exhaustMap,
  filter,
  first,
  map,
  mergeMap,
  repeat,
  retry,
  switchMap,
  tap,
  throttleTime,
} from 'rxjs/operators';

import { messageOf } from '@core/helpers';
import { LANG_STORAGE_KEY } from '@core/i18n';
import { ApiProvider } from '@core/providers';
import { isSignedIn, SessionService } from '@core/session';
import { applyTheme, THEME_STORAGE_KEY } from '@core/theme';

import {
  appStarted,
  checkVerification,
  failed,
  markAllNotificationsRead,
  markNotificationRead,
  meLoaded,
  notificationReceived,
  notificationsLoaded,
  sendVerificationEmail,
  setLang,
  setTheme,
  signOut,
  verificationEmailSent,
} from './app-actions';

/**
 * Everything the app shell does with the outside world: the session, the
 * stored preferences, the inbox. Registered in `AppStore`'s
 * `createEpicRegistry(...)` - an effect that is not listed there never runs.
 */
@Injectable()
export class AppEffects {
  @Inject(ApiProvider)
  private api!: ApiProvider;

  @Inject(SessionService)
  private session!: SessionService;

  /** Once: follow the session for the life of the page. */
  me$ = createEffect()((action$) =>
    action$.pipe(
      ofType(appStarted),
      first(),
      switchMap(() => this.session.me$),
      map((me) => meLoaded(me)),
    ),
  );

  signOut$ = createEffect({ dispatch: false })((action$) =>
    action$.pipe(
      ofType(signOut),
      exhaustMap(() => this.session.signOut().pipe(catchError(() => EMPTY))),
    ),
  );

  // --- preferences: remembered in this browser, applied to the document ---

  lang$ = createEffect({ dispatch: false })((action$) =>
    action$.pipe(
      ofType(setLang),
      tap(({ payload }) => {
        localStorage.setItem(LANG_STORAGE_KEY, payload);
        document.documentElement.lang = payload;
      }),
    ),
  );

  theme$ = createEffect({ dispatch: false })((action$) =>
    action$.pipe(
      ofType(setTheme),
      tap(({ payload }) => {
        localStorage.setItem(THEME_STORAGE_KEY, payload);
        applyTheme(payload);
      }),
    ),
  );

  // --- e-mail verification ---

  sendVerificationEmail$ = createEffect()((action$) =>
    action$.pipe(
      ofType(sendVerificationEmail),
      exhaustMap(({ payload: continueUrl }) =>
        this.session.sendVerificationEmail(continueUrl).pipe(
          map(() => verificationEmailSent()),
          catchError((e) =>
            this.session
              .problem(e)
              .pipe(map((p) => failed(p.message || messageOf(e)))),
          ),
        ),
      ),
    ),
  );

  checkVerification$ = createEffect()((action$) =>
    action$.pipe(
      ofType(checkVerification),
      exhaustMap(() =>
        this.session.refreshVerification().pipe(
          map((me) => meLoaded(me)),
          catchError((e) => of(failed(messageOf(e)))),
        ),
      ),
    ),
  );

  // --- inbox ---

  notifications$ = createEffect()((action$) =>
    action$.pipe(
      ofType(meLoaded),
      filter(({ payload }) => isSignedIn(payload)),
      switchMap(() => this.inbox()),
    ),
  );

  /**
   * Live: a socket is who it was when it connected, so every change of the
   * signed-in user closes it; a signed-in user then subscribes again (as
   * themselves), a guest does not.
   *
   * A lost socket (refused, the lambda restarted) is NOT the end: the client
   * reconnects by itself, and a stream that errors is listened to again
   * (1 s, 2 s, 4 s ... up to 30 s). Every connect sends a FRESH token
   * (core.module.ts) - the old default re-sent an expired one forever. After
   * a reconnect what is on screen is read again (`refreshOpen`): what came
   * in or changed meanwhile was not pushed. A tab back from the background
   * or a device back online, too. The `changed` stream ("this changed, by
   * id") only forgets things in the cache; the pages that show them read
   * them again by themselves (`api.watch*`).
   */
  notificationReceived$ = createEffect()((action$) =>
    action$.pipe(
      ofType(meLoaded),
      map(({ payload }) => (isSignedIn(payload) ? payload.viewer.id : '')),
      // the same user loaded again: keep the socket
      distinctUntilChanged(),
      switchMap((userId) => {
        this.api.resetSocket();
        return userId ? merge(this.live(), this.catchUp()) : EMPTY;
      }),
    ),
  );

  /**
   * The newest notifications into the bell, kept open (`watch`): the bell
   * is always on screen, so a catch-up after a loss reads it again
   * (`refreshOpen`). Never an error on the page.
   */
  private inbox() {
    return this.api.watch('notifications.query.graphql', { limit: 30 }).pipe(
      map(({ notifications }) => notificationsLoaded(notifications)),
      catchError(() => EMPTY),
    );
  }

  private live() {
    let attempt = 0;
    return defer(() =>
      merge(
        // after a loss: what arrived and changed while the stream was down
        attempt++ ? this.refreshOpen() : EMPTY,
        this.api
          .listen('notification-received.subscription.graphql')
          .pipe(map(({ notificationReceived: n }) => notificationReceived(n))),
        // "this changed, by id": forget it; the pages on screen read it
        // again (ApiProvider.watch) - never a reload of a whole page
        this.api.listen('changed.subscription.graphql').pipe(
          mergeMap(({ changed }) => {
            this.api.forget(changed);
            return EMPTY;
          }),
        ),
      ),
    ).pipe(
      retry({
        resetOnSuccess: true,
        delay: (_error, failures) => {
          // stop the dead socket's own loop; the next listen connects anew
          this.api.resetSocket();
          return timer(Math.min(30_000, 1000 * 2 ** (failures - 1)));
        },
      }),
      // a stream that ENDED (socket terminated under it) starts again too
      repeat({ delay: () => timer(1_000) }),
    );
  }

  /** What is on screen, read again (the changes meanwhile were missed). */
  private refreshOpen() {
    return this.api.refreshOpen().pipe(mergeMap(() => EMPTY));
  }

  private catchUp() {
    return merge(
      this.api.reconnected(),
      fromEvent(document, 'visibilitychange').pipe(
        filter(() => document.visibilityState === 'visible'),
      ),
      fromEvent(window, 'online'),
    ).pipe(
      throttleTime(5_000),
      switchMap(() => this.refreshOpen()),
    );
  }

  markNotificationRead$ = createEffect({
    dispatch: false,
  })((action$) =>
    action$.pipe(
      ofType(markNotificationRead),
      mergeMap(({ payload: id }) =>
        this.api
          .write('mark-notification-read.mutation.graphql', { id })
          .pipe(catchError(() => EMPTY)),
      ),
    ),
  );

  markAllNotificationsRead$ = createEffect({
    dispatch: false,
  })((action$) =>
    action$.pipe(
      ofType(markAllNotificationsRead),
      exhaustMap(() =>
        this.api
          .write('mark-all-notifications-read.mutation.graphql', {})
          .pipe(catchError(() => EMPTY)),
      ),
    ),
  );
}
