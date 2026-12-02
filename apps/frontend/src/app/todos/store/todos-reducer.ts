import { byUrgency } from '@starter/shared';
import { produce } from 'immer';
import { on, reducer } from 'ts-action';

import type { ITodo } from '@introspection/index';

import {
  closeForm,
  deleteTodo,
  disarm,
  enterTodos,
  failed,
  openForm,
  problemsFound,
  saveTodo,
  setDraft,
  setTab,
  todoChanged,
  todoSaved,
  todosLoaded,
  toggleDone,
} from './todos-actions';
import { draftOf, initialTodosState, TodosState } from './todos-state';

/** Put a todo in the list (or take it out), in the list's order. */
const upsert = (todos: ITodo[], todo: ITodo, deleted = false): ITodo[] =>
  [...todos.filter((t) => t.id !== todo.id), ...(deleted ? [] : [todo])].sort(
    byUrgency,
  );

/**
 * Pure: state + action -> state. No requests, no timers - those are
 * effects (todos-effects.ts).
 */
export const todosReducer = reducer<TodosState>(
  initialTodosState,

  // the store outlives the page: what must not survive navigation is reset
  on(enterTodos, (s) =>
    produce(s, (d) => {
      d.editing = '';
      d.problems = {};
      d.saving = false;
      d.busy = [];
      d.armed = '';
      d.error = '';
    }),
  ),
  on(todosLoaded, (s, { payload }) =>
    produce(s, (d) => {
      d.todos = payload.todos;
      d.form = payload.form;
    }),
  ),
  on(setTab, (s, { payload }) =>
    s.tab === payload
      ? s
      : produce(s, (d) => {
          d.tab = payload;
        }),
  ),

  on(openForm, (s, { payload }) =>
    produce(s, (d) => {
      d.editing = payload;
      d.draft = draftOf(
        s.form,
        payload === 'new' ? null : s.todos?.find((t) => t.id === payload),
      );
      d.problems = {};
      d.error = '';
    }),
  ),
  on(closeForm, (s) =>
    produce(s, (d) => {
      d.editing = '';
      d.problems = {};
    }),
  ),
  on(setDraft, (s, { payload }) =>
    produce(s, (d) => {
      Object.assign(d.draft, payload);
      // a fixed field stops being wrong; the rest is checked on save
      for (const name of Object.keys(payload)) delete d.problems[name];
      d.error = '';
    }),
  ),
  on(saveTodo, (s) =>
    produce(s, (d) => {
      d.saving = true;
      d.error = '';
    }),
  ),
  // the shared rules found something: shown under the fields, nothing sent
  on(problemsFound, (s, { payload }) =>
    produce(s, (d) => {
      d.saving = false;
      d.problems = payload;
    }),
  ),
  on(todoSaved, (s, { payload }) =>
    produce(s, (d) => {
      d.saving = false;
      d.editing = '';
      d.todos = upsert(s.todos ?? [], payload);
    }),
  ),

  on(toggleDone, (s, { payload }) =>
    produce(s, (d) => {
      d.busy = [...s.busy, payload.id];
    }),
  ),
  on(deleteTodo, (s, { payload }) =>
    produce(s, (d) => {
      if (s.armed === payload) {
        d.armed = '';
        d.busy = [...s.busy, payload];
      } else {
        d.armed = payload;
      }
    }),
  ),
  on(disarm, (s) =>
    s.armed
      ? produce(s, (d) => {
          d.armed = '';
        })
      : s,
  ),
  // idempotent: the same change may come back from the API AND the socket
  on(todoChanged, (s, { payload }) =>
    produce(s, (d) => {
      d.busy = s.busy.filter((id) => id !== payload.todo.id);
      if (s.todos) d.todos = upsert(s.todos, payload.todo, payload.deleted);
      if (payload.deleted && s.editing === payload.todo.id) d.editing = '';
    }),
  ),
  on(failed, (s, { payload }) =>
    produce(s, (d) => {
      d.saving = false;
      d.error = payload.message;
      if (payload.id) d.busy = s.busy.filter((id) => id !== payload.id);
    }),
  ),
);
