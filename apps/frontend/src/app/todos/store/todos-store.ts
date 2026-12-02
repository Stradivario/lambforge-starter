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

import { TodosAction } from './todos-actions';
import { TodosEffects } from './todos-effects';
import { todosReducer } from './todos-reducer';
import { initialTodosState, TodosState } from './todos-state';

/**
 * The todos store (`@rxdi/redux-store`): one action queue, one reducer,
 * the effects of `TodosEffects`. A singleton, so it outlives the page
 * component the router re-creates on every navigation.
 */
@Injectable()
export class TodosStore {
  @Inject(TodosEffects)
  private effects!: TodosEffects;

  private readonly actions$ = new Subject<TodosAction>();
  private readonly destroy$ = new Subject<void>();
  private readonly store: Store<TodosState>;
  readonly state$: Observable<TodosState>;

  constructor() {
    this.store = createStore<TodosState, AnyAction>({
      actionStream$: this.actions$.asObservable(),
      reducer$: of(todosReducer),
      initialState$: of(initialTodosState),
      devTools: { name: 'todos' },
      // RULE: every effect must be listed here or it never runs.
      epic$: createEpicRegistry(
        this.effects.todos$,
        this.effects.todoChanged$,
        this.effects.saveTodo$,
        this.effects.toggleDone$,
        this.effects.deleteTodo$,
      ),
      destroy$: this.destroy$,
    });
    this.state$ = this.store.state$.pipe(
      distinctUntilChanged(),
      shareReplay(1),
    );
  }

  /** The ONLY way in - the store merges it with what the effects emit. */
  dispatch(action: TodosAction): void {
    this.actions$.next(action);
  }

  /** A view model: emits only when one of its fields changed (shallow). */
  select<T>(project: (s: TodosState) => T): Observable<T> {
    return this.state$.pipe(map(project), distinctUntilChanged(shallowEqual));
  }
}
