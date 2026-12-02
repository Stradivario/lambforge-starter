import { Inject, Injectable } from '@rxdi/core';
import {
  AnyAction,
  createEpicRegistry,
  createStore,
  Store,
} from '@rxdi/redux-store';
import { Observable, of, Subject } from 'rxjs';
import { distinctUntilChanged, map, shareReplay } from 'rxjs/operators';

import { shallowEqual } from '@core/helpers';

import { AdminAction } from './admin-actions';
import { AdminEffects } from './admin-effects';
import { adminReducer } from './admin-reducer';
import { AdminState, initialAdminState } from './admin-state';

/**
 * The admin store (`@rxdi/redux-store`): one action queue, one reducer,
 * the effects of `AdminEffects`. A singleton, so it outlives the page
 * component the router re-creates on every navigation.
 */
@Injectable()
export class AdminStore {
  @Inject(AdminEffects)
  private effects!: AdminEffects;

  private readonly actions$ = new Subject<AdminAction>();
  private readonly destroy$ = new Subject<void>();
  private readonly store: Store<AdminState>;
  readonly state$: Observable<AdminState>;

  constructor() {
    this.store = createStore<AdminState, AnyAction>({
      actionStream$: this.actions$.asObservable(),
      reducer$: of(adminReducer),
      initialState$: of(initialAdminState),
      devTools: { name: 'admin' },
      // RULE: every effect must be listed here or it never runs.
      epic$: createEpicRegistry(
        this.effects.load$,
        this.effects.announce$,
        this.effects.redeliver$,
      ),
      destroy$: this.destroy$,
    });
    this.state$ = this.store.state$.pipe(
      distinctUntilChanged(),
      shareReplay(1),
    );
  }

  /** The ONLY way in - the store merges it with what the effects emit. */
  dispatch(action: AdminAction): void {
    this.actions$.next(action);
  }

  /** A view model: emits only when one of its fields changed (shallow). */
  select<T>(project: (s: AdminState) => T): Observable<T> {
    return this.state$.pipe(map(project), distinctUntilChanged(shallowEqual));
  }
}
