import { Inject, Injectable } from '@rxdi/core';
import { createEffect, ofType } from '@rxdi/redux-store';
import { Observable, of } from 'rxjs';
import {
  catchError,
  concatMap,
  exhaustMap,
  map,
  switchMap,
  takeUntil,
  withLatestFrom,
} from 'rxjs/operators';

import { messageOf } from '@core/helpers';
import { ApiProvider } from '@core/providers';
import {
  canInstall$,
  install,
  pushState,
  subscribePush,
  unsubscribePush,
} from '@core/pwa';

import {
  activityLoaded,
  appInstalled,
  deviceChecked,
  deviceRemoved,
  disablePush,
  enablePush,
  enterProfile,
  failed,
  installApp,
  installOffered,
  preferencesSaved,
  ProfileAction,
  pushDisabled,
  pushEnabled,
  removeDevice,
  sendTest,
  settingsLoaded,
  testSent,
  toggle,
} from './profile-actions';
import { ProfileState } from './profile-state';

const fail = (e: unknown) => of(failed(messageOf(e)));

/**
 * What the profile page does with the outside world: the API and the
 * browser (permission, push subscription, install). Registered in
 * `ProfileStore`'s `createEpicRegistry(...)`.
 */
@Injectable()
export class ProfileEffects {
  @Inject(ApiProvider)
  private api!: ApiProvider;

  /** The settings, then whether THIS browser gets push. */
  load$ = createEffect()((action$) =>
    action$.pipe(
      ofType(enterProfile),
      switchMap(() =>
        this.api.read('notification-settings.query.graphql').pipe(
          switchMap(({ notificationSettings }) =>
            pushState(notificationSettings.pushPublicKey).pipe(
              map(deviceChecked),
              catchError(() => of(deviceChecked('off'))),
              (device$) =>
                new Observable<ProfileAction>((out) => {
                  out.next(settingsLoaded(notificationSettings));
                  return device$.subscribe(out);
                }),
            ),
          ),
          catchError(fail),
        ),
      ),
    ),
  );

  /** The person's own audit trail - every change they made. */
  activity$ = createEffect()((action$) =>
    action$.pipe(
      ofType(enterProfile),
      switchMap(() =>
        this.api.read('activity.query.graphql', { limit: 20 }).pipe(
          map(({ activity }) => activityLoaded(activity)),
          catchError(fail),
        ),
      ),
    ),
  );

  /** "Install" is offered only while the browser allows it. */
  install$ = createEffect()((action$) =>
    action$.pipe(
      ofType(enterProfile),
      switchMap(() =>
        canInstall$.pipe(
          map(installOffered),
          takeUntil(action$.pipe(ofType(enterProfile))),
        ),
      ),
    ),
  );

  toggle$ = createEffect()((action$) =>
    action$.pipe(
      ofType(toggle),
      // one save after another: a fast second click must not overtake
      concatMap(({ payload }) =>
        this.api
          .write('save-notification-preferences.mutation.graphql', {
            preferences: payload.preferences,
          })
          .pipe(
            map(({ saveNotificationPreferences }) =>
              preferencesSaved(saveNotificationPreferences),
            ),
            catchError(fail),
          ),
      ),
    ),
  );

  enable$ = createEffect<ProfileState>()((action$, state$) =>
    action$.pipe(
      ofType(enablePush),
      withLatestFrom(state$),
      exhaustMap(([, state]) =>
        subscribePush(state.settings?.pushPublicKey ?? '').pipe(
          switchMap((subscription) =>
            this.api.write('save-push-subscription.mutation.graphql', {
              subscription,
              userAgent: navigator.userAgent,
            }),
          ),
          map(({ savePushSubscription }) => pushEnabled(savePushSubscription)),
          catchError((e: { code?: string }) =>
            e?.code === 'blocked' ? of(deviceChecked('blocked')) : fail(e),
          ),
        ),
      ),
    ),
  );

  disable$ = createEffect()((action$) =>
    action$.pipe(
      ofType(disablePush),
      exhaustMap(() =>
        unsubscribePush().pipe(
          switchMap((endpoint) =>
            endpoint
              ? this.api
                  .write('delete-push-subscription.mutation.graphql', {
                    endpoint,
                  })
                  .pipe(map(() => endpoint))
              : of(null),
          ),
          map(pushDisabled),
          catchError(fail),
        ),
      ),
    ),
  );

  /** A device was turned off elsewhere: reload, so the list is true. */
  disabled$ = createEffect()((action$) =>
    action$.pipe(
      ofType(pushDisabled),
      switchMap(() =>
        this.api.read('notification-settings.query.graphql').pipe(
          map(({ notificationSettings }) =>
            settingsLoaded(notificationSettings),
          ),
          catchError(fail),
        ),
      ),
    ),
  );

  remove$ = createEffect()((action$) =>
    action$.pipe(
      ofType(removeDevice),
      concatMap(({ payload: id }) =>
        this.api
          .write('delete-push-subscription.mutation.graphql', { id })
          .pipe(
            map(() => deviceRemoved(id)),
            catchError(fail),
          ),
      ),
    ),
  );

  test$ = createEffect()((action$) =>
    action$.pipe(
      ofType(sendTest),
      exhaustMap(() =>
        this.api.write('send-test-notification.mutation.graphql', {}).pipe(
          map(() => testSent()),
          catchError(fail),
        ),
      ),
    ),
  );

  installApp$ = createEffect()((action$) =>
    action$.pipe(
      ofType(installApp),
      exhaustMap(() =>
        install().pipe(
          map(appInstalled),
          catchError(() => of(appInstalled(false))),
        ),
      ),
    ),
  );
}
