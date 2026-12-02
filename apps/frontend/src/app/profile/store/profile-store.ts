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

import { ProfileAction } from './profile-actions';
import { ProfileEffects } from './profile-effects';
import { profileReducer } from './profile-reducer';
import { initialProfileState, ProfileState } from './profile-state';

/**
 * The profile store (`@rxdi/redux-store`): one action queue, one reducer,
 * the effects of `ProfileEffects`. A singleton, so it outlives the page
 * component the router re-creates on every navigation.
 */
@Injectable()
export class ProfileStore {
  @Inject(ProfileEffects)
  private effects!: ProfileEffects;

  private readonly actions$ = new Subject<ProfileAction>();
  private readonly destroy$ = new Subject<void>();
  private readonly store: Store<ProfileState>;
  readonly state$: Observable<ProfileState>;

  constructor() {
    this.store = createStore<ProfileState, AnyAction>({
      actionStream$: this.actions$.asObservable(),
      reducer$: of(profileReducer),
      initialState$: of(initialProfileState),
      devTools: { name: 'profile' },
      // RULE: every effect must be listed here or it never runs.
      epic$: createEpicRegistry(
        this.effects.load$,
        this.effects.activity$,
        this.effects.install$,
        this.effects.toggle$,
        this.effects.enable$,
        this.effects.disable$,
        this.effects.disabled$,
        this.effects.remove$,
        this.effects.test$,
        this.effects.installApp$,
      ),
      destroy$: this.destroy$,
    });
    this.state$ = this.store.state$.pipe(
      distinctUntilChanged(),
      shareReplay(1),
    );
  }

  /** The ONLY way in - the store merges it with what the effects emit. */
  dispatch(action: ProfileAction): void {
    this.actions$.next(action);
  }

  /** A view model: emits only when one of its fields changed (shallow). */
  select<T>(project: (s: ProfileState) => T): Observable<T> {
    return this.state$.pipe(map(project), distinctUntilChanged(shallowEqual));
  }
}
