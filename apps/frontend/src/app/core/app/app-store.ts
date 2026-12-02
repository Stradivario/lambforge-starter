import { Inject, Injectable } from '@rxdi/core';
import {
  AnyAction,
  createEpicRegistry,
  createStore,
  Store,
} from '@rxdi/redux-store';
import type { Lang, NotificationCategory } from '@starter/shared';
import { combineLatest, merge, Observable, of, Subject } from 'rxjs';
import {
  auditTime,
  distinctUntilChanged,
  filter,
  map,
  shareReplay,
  switchMap,
} from 'rxjs/operators';

import { shallowEqual } from '@core/helpers';
import { initialLang, LANG_STORAGE_KEY } from '@core/i18n';
import {
  applyTheme,
  initialTheme,
  installThemes,
  THEME_STORAGE_KEY,
} from '@core/theme';

import { AppAction } from './app-actions';
import { AppEffects } from './app-effects';
import { appReducer } from './app-reducer';
import {
  AppState,
  initialAppState,
  UserContext,
  userContext,
} from './app-state';

/**
 * The app store (`@rxdi/redux-store`): session, language,
 * theme and inbox. A singleton - the shell and every feature share it.
 *
 * Features do not copy the session into their own store. They ask:
 *   `app.user$`             who is signed in (emits once someone is, and
 *                           again when the person changes)
 *   `app.live(...)`         the same, AND again whenever something of
 *                           those categories changed elsewhere (a live
 *                           notification) - a list page reloads on it
 *   `app.withContext(m$)`   a view model + the language and who is signed
 *                           in, so a component
 *                           re-renders when the language changes
 */
@Injectable()
export class AppStore {
  @Inject(AppEffects)
  private effects!: AppEffects;

  private readonly actions$ = new Subject<AppAction>();
  private readonly destroy$ = new Subject<void>();
  private readonly store: Store<AppState>;
  readonly state$: Observable<AppState>;
  readonly lang$: Observable<Lang>;
  readonly user$: Observable<UserContext>;

  constructor() {
    // What this browser remembers - read once, at the edge.
    const lang = initialLang(localStorage.getItem(LANG_STORAGE_KEY));
    const theme = initialTheme(localStorage.getItem(THEME_STORAGE_KEY));
    installThemes();
    applyTheme(theme);
    document.documentElement.lang = lang;

    this.store = createStore<AppState, AnyAction>({
      actionStream$: this.actions$.asObservable(),
      reducer$: of(appReducer(initialAppState(lang, theme))),
      initialState$: of(initialAppState(lang, theme)),
      devTools: { name: 'app' },
      // RULE: every effect must be listed here or it never runs.
      epic$: createEpicRegistry(
        this.effects.me$,
        this.effects.signOut$,
        this.effects.lang$,
        this.effects.theme$,
        this.effects.sendVerificationEmail$,
        this.effects.checkVerification$,
        this.effects.notifications$,
        this.effects.notificationReceived$,
        this.effects.markNotificationRead$,
        this.effects.markAllNotificationsRead$,
      ),
      destroy$: this.destroy$,
    });
    this.state$ = this.store.state$.pipe(
      distinctUntilChanged(),
      shareReplay(1),
    );
    this.lang$ = this.select((s) => s.lang);
    this.user$ = this.state$.pipe(
      map(userContext),
      filter((context): context is UserContext => !!context),
      distinctUntilChanged(shallowEqual),
      shareReplay(1),
    );
  }

  /**
   * `user$`, re-emitted when something of these categories changed
   * categories (or after a catch-up) - load a list with it and it stays
   * true without a refresh. Several at once arrive as one reload.
   */
  live(...categories: NotificationCategory[]): Observable<UserContext> {
    return this.user$.pipe(
      switchMap((context) =>
        merge(
          of(context),
          this.effects.changed$.pipe(
            filter((c) => c === null || categories.includes(c)),
            auditTime(300),
            map(() => context),
          ),
        ),
      ),
    );
  }

  /** The ONLY way in - the store merges it with what the effects emit. */
  dispatch(action: AppAction): void {
    this.actions$.next(action);
  }

  /**
   * A view model of the state. Emits only when one of its fields changed
   * (shallow), so an unrelated action never re-renders a component.
   */
  select<T>(project: (s: AppState) => T): Observable<T> {
    return this.state$.pipe(map(project), distinctUntilChanged(shallowEqual));
  }

  /** A feature's view model + the language and who is signed in. */
  withContext<T extends object>(
    model$: Observable<T>,
  ): Observable<T & { lang: Lang; context: UserContext | null }> {
    return combineLatest([
      model$,
      this.lang$,
      this.state$.pipe(map(userContext), distinctUntilChanged(shallowEqual)),
    ]).pipe(map(([model, lang, context]) => ({ ...model, lang, context })));
  }
}
