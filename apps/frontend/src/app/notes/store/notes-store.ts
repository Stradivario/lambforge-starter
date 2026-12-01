import { Inject, Injectable } from '@rxdi/core';
import { createEpicRegistry, createStore, Store } from '@rxdi/redux-store';
import { Observable, of, Subject } from 'rxjs';
import { distinctUntilChanged, map, shareReplay } from 'rxjs/operators';

import { NotesAction } from './notes-actions';
import { NotesEffects } from './notes-effects';
import { notesReducer } from './notes-reducer';
import { initialNotesState, NotesState } from './notes-state';

/** Same keys, same values (one level deep) - a view model didn't change. */
function shallowEqual<T>(a: T, b: T): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const ka = Object.keys(a) as (keyof T)[];
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

/**
 * The notes store (`@rxdi/redux-store`): one action queue, one reducer, the
 * effects of `NotesEffects`. A singleton, so it outlives the page component
 * the router re-creates on every navigation.
 *
 * Components get it through `Providers: DefineDependencies(NotesStore)`,
 * read with `select(...)` inside `State` and act with Readers that
 * `dispatch`. Only streams: no synchronous `getState()`.
 */
@Injectable()
export class NotesStore {
  @Inject(NotesEffects)
  private effects!: NotesEffects;

  private readonly actions$ = new Subject<NotesAction>();
  private readonly destroy$ = new Subject<void>();
  private readonly store: Store<NotesState>;
  readonly state$: Observable<NotesState>;

  constructor() {
    this.store = createStore<NotesState, NotesAction>({
      actionStream$: this.actions$.asObservable(),
      reducer$: of(notesReducer),
      initialState$: of(initialNotesState),
      devTools: { name: 'notes' },
      // RULE: every effect must be listed here or it never runs.
      epic$: createEpicRegistry(
        this.effects.notes$,
        this.effects.noteEvents$,
        this.effects.createNote$,
        this.effects.deleteNote$,
        this.effects.disarm$,
      ),
      destroy$: this.destroy$,
    });
    this.state$ = this.store.state$.pipe(
      distinctUntilChanged(),
      shareReplay(1),
    );
  }

  /** The ONLY way in - the store merges it with what the effects emit. */
  dispatch(action: NotesAction): void {
    this.actions$.next(action);
  }

  /**
   * A view model of the state. Emits only when one of its fields changed
   * (shallow), so an unrelated action never re-renders a component.
   */
  select<T>(project: (s: NotesState) => T): Observable<T> {
    return this.state$.pipe(map(project), distinctUntilChanged(shallowEqual));
  }
}
