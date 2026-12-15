import { Inject, Injectable } from '@rxdi/core';
import { AnyAction, createEffect, ofType } from '@rxdi/redux-store';
import { EMPTY, Observable, of, timer } from 'rxjs';
import {
  catchError,
  exhaustMap,
  map,
  mergeMap,
  switchMap,
  withLatestFrom,
} from 'rxjs/operators';

import { AppStore } from '@core/app';
import { messageOf } from '@core/helpers';
import { ApiProvider } from '@core/providers';

import {
  deleteTodo,
  disarm,
  enterTodos,
  failed,
  problemsFound,
  saveTodo,
  todoChanged,
  todoSaved,
  todosLoaded,
  toggleDone,
} from './todos-actions';
import { todoProblems, TodosState, toTodoInput } from './todos-state';

/** How long a "Delete" stays armed. */
export const ARMED_MS = 4000;

/**
 * Everything the todos page does with the outside world - the thunks of
 * this store. The component only dispatches; every call goes through here,
 * each effect named after the document it sends. Registered in
 * `TodosStore`'s `createEpicRegistry(...)` - an effect that is not listed
 * there never runs.
 */
@Injectable()
export class TodosEffects {
  @Inject(ApiProvider)
  private api!: ApiProvider;

  @Inject(AppStore)
  private app!: AppStore;

  /**
   * The list and the form in ONE request, kept open (`watchAll`): a change
   * on another device arrives as "Todo <id> changed" (`changed`), the cache
   * forgets it and this emits the list read again - no effect of its own.
   */
  todos$ = createEffect()((action$) =>
    action$.pipe(
      ofType(enterTodos),
      switchMap(() => this.app.user$),
      switchMap(() =>
        this.api
          .watchAll('todos', [
            { query: 'todos.query.graphql', variables: {} },
            { query: 'form.query.graphql', variables: { name: 'todo' } },
          ])
          .pipe(
            map(({ todos, form }) =>
              todosLoaded({ todos: todos ?? [], form: form ?? null }),
            ),
            catchError((e) => of(failed({ message: messageOf(e) }))),
          ),
      ),
    ),
  );

  /**
   * Add or edit: the shared rules first (the same the API runs), so a wrong
   * draft never leaves the browser. A second click while sending is ignored.
   */
  saveTodo$ = createEffect<TodosState>()((action$, state$) =>
    action$.pipe(
      ofType(saveTodo),
      withLatestFrom(state$, this.app.lang$),
      exhaustMap(([, s, lang]): Observable<AnyAction> => {
        const problems = todoProblems(s.form, s.draft, lang);
        if (Object.keys(problems).length || !s.form) {
          return of(problemsFound(problems));
        }
        const isNew = s.editing === 'new';
        const input = toTodoInput(s.form, s.draft, isNew);
        const sent = isNew
          ? this.api
              .write('create-todo.mutation.graphql', { input })
              .pipe(map(({ createTodo }) => createTodo))
          : this.api
              .write('update-todo.mutation.graphql', { id: s.editing, input })
              .pipe(map(({ updateTodo }) => updateTodo));
        return sent.pipe(
          map((todo) => todoSaved(todo)),
          catchError((e) => of(failed({ message: messageOf(e) }))),
        );
      }),
    ),
  );

  /** Tick off / open again: parallel, one per todo. */
  toggleDone$ = createEffect()((action$) =>
    action$.pipe(
      ofType(toggleDone),
      mergeMap(({ payload: todo }) =>
        this.api
          .write('set-todo-done.mutation.graphql', {
            id: todo.id,
            done: !todo.done,
          })
          .pipe(
            map(({ setTodoDone }) =>
              todoChanged({ todo: setTodoDone, deleted: false }),
            ),
            catchError((e) =>
              of(failed({ message: messageOf(e), id: todo.id })),
            ),
          ),
      ),
    ),
  );

  /**
   * Delete in two clicks. An effect sees the state BEFORE its action: armed
   * for this id then = this is the second click.
   */
  deleteTodo$ = createEffect<TodosState>()((action$, state$) =>
    action$.pipe(
      ofType(deleteTodo),
      withLatestFrom(state$),
      mergeMap(([{ payload: id }, s]) => {
        if (s.armed !== id) {
          // the first click: disarm by itself after a while
          return timer(ARMED_MS).pipe(map(() => disarm()));
        }
        const todo = s.todos?.find((t) => t.id === id);
        return !todo
          ? EMPTY
          : this.api.write('delete-todo.mutation.graphql', { id }).pipe(
              map(() => todoChanged({ todo, deleted: true })),
              catchError((e) => of(failed({ message: messageOf(e), id }))),
            );
      }),
    ),
  );
}
