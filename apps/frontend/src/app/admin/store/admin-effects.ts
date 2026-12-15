import { Inject, Injectable } from '@rxdi/core';
import { AnyAction, createEffect, ofType } from '@rxdi/redux-store';
import { formInput, validateForm } from '@starter/shared';
import { EMPTY, merge, Observable, of } from 'rxjs';
import {
  auditTime,
  catchError,
  exhaustMap,
  map,
  switchMap,
  withLatestFrom,
} from 'rxjs/operators';

import { AppStore } from '@core/app';
import { defOf } from '@core/forms';
import { messageOf } from '@core/helpers';
import { ApiProvider } from '@core/providers';

import {
  activityLoaded,
  AdminAction,
  announce,
  announced,
  announceLoaded,
  announceProblems,
  enterAdmin,
  eventRedelivered,
  eventsLoaded,
  failed,
  openTab,
  overviewLoaded,
  redeliver,
  setEventStatus,
  setSearch,
  usersLoaded,
} from './admin-actions';
import { AdminState } from './admin-state';

const fail = (e: unknown) => of(failed(messageOf(e)));

/** The admin panel's reads and its two writes. Listed in `AdminStore`. */
@Injectable()
export class AdminEffects {
  @Inject(ApiProvider)
  private api!: ApiProvider;

  @Inject(AppStore)
  private app!: AppStore;

  /** What the open tab shows, loaded when it opens or its filter changes. */
  load$ = createEffect<AdminState>()((action$, state$) =>
    // What to load is read from the action where it carries it: an effect
    // sees the state BEFORE its action, so `state$` still has the old tab.
    merge(
      action$.pipe(
        ofType(enterAdmin),
        withLatestFrom(state$),
        map(([, s]) => ({
          tab: s.tab,
          search: s.search,
          status: s.eventStatus,
        })),
      ),
      action$.pipe(
        ofType(openTab),
        withLatestFrom(state$),
        map(([{ payload }, s]) => ({
          tab: payload,
          search: '',
          status: s.eventStatus,
        })),
      ),
      action$.pipe(
        ofType(setEventStatus),
        withLatestFrom(state$),
        map(([{ payload }, s]) => ({
          tab: s.tab,
          search: s.search,
          status: payload,
        })),
      ),
      // typing in the search box: one request per pause
      action$.pipe(
        ofType(setSearch),
        auditTime(250),
        withLatestFrom(state$),
        map(([{ payload }, s]) => ({
          tab: s.tab,
          search: payload,
          status: s.eventStatus,
        })),
      ),
    ).pipe(
      // kept open (`watch*`): what the cache learns (an answer, a live
      // change) shows without a reload
      switchMap((q): Observable<AdminAction> => {
        const s = { tab: q.tab, search: q.search, eventStatus: q.status };
        const search = s.search.trim() || null;
        switch (s.tab) {
          case 'announce':
            // the form + the people it may go to, in ONE request
            return this.api
              .watchAll('adminAnnounce', [
                {
                  query: 'form.query.graphql',
                  variables: { name: 'announcement' },
                },
                { query: 'admin-users.query.graphql', variables: {} },
              ])
              .pipe(
                map(({ form, adminUsers }) =>
                  announceLoaded({
                    form: form ?? null,
                    users: adminUsers ?? [],
                  }),
                ),
                catchError(fail),
              );
          case 'users':
            return this.api.watch('admin-users.query.graphql', { search }).pipe(
              map(({ adminUsers }) => usersLoaded(adminUsers)),
              catchError(fail),
            );
          case 'notifications':
            return this.api
              .watch('admin-notification-events.query.graphql', {
                status: s.eventStatus || null,
              })
              .pipe(
                map(({ adminNotificationEvents }) =>
                  eventsLoaded(adminNotificationEvents),
                ),
                catchError(fail),
              );
          case 'activity':
            return this.api
              .watch('admin-activity.query.graphql', { limit: 200 })
              .pipe(
                map(({ adminActivity }) => activityLoaded(adminActivity)),
                catchError(fail),
              );
          default:
            return this.api.watch('admin-overview.query.graphql').pipe(
              map(({ adminOverview }) => overviewLoaded(adminOverview)),
              catchError(fail),
            );
        }
      }),
    ),
  );

  /** The shared rules first (the API runs the same), then send. */
  announce$ = createEffect<AdminState>()((action$, state$) =>
    action$.pipe(
      ofType(announce),
      withLatestFrom(state$, this.app.lang$),
      exhaustMap(([, s, lang]): Observable<AnyAction> => {
        if (!s.form) return EMPTY;
        const def = defOf(s.form);
        const problems = validateForm(def, s.draft, lang, {
          users: (s.users ?? []).map((u) => u.userId),
        });
        if (Object.keys(problems).length) return of(announceProblems(problems));
        return this.api
          .write('admin-announce.mutation.graphql', {
            input: formInput(def, s.draft),
          })
          .pipe(
            map(({ adminAnnounce }) => announced(adminAnnounce)),
            catchError(fail),
          );
      }),
    ),
  );

  redeliver$ = createEffect()((action$) =>
    action$.pipe(
      ofType(redeliver),
      exhaustMap(({ payload: id }) =>
        this.api
          .write('admin-redeliver-notification.mutation.graphql', { id })
          .pipe(
            map(({ adminRedeliverNotification }) =>
              eventRedelivered(adminRedeliverNotification),
            ),
            catchError(fail),
          ),
      ),
    ),
  );
}
