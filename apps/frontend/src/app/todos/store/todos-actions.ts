import type { FormErrors, FormValues } from '@starter/shared';
import { action, payload } from 'ts-action';

import type { IFormDefinition, ITodo } from '@introspection/index';

import type { TodosTab } from './todos-state';

/**
 * One action per thing that happens, named for what happened - and one
 * action + one effect per API operation, named after it.
 */

/** The page was opened: (re)load the list and the form. */
export const enterTodos = action('[todos] enter');
export const todosLoaded = action(
  '[todos] loaded',
  payload<{ todos: ITodo[]; form: IFormDefinition | null }>(),
);
export const setTab = action('[todos] tab', payload<TodosTab>());

// --- the form ---
/** Open the form: 'new', or the id of the todo to edit. */
export const openForm = action('[todos] open form', payload<string>());
export const closeForm = action('[todos] close form');
export const setDraft = action('[todos] draft', payload<Partial<FormValues>>());
export const saveTodo = action('[todos] save');
export const todoSaved = action('[todos] saved', payload<ITodo>());
/** The shared rules refused the draft: field -> message, nothing was sent. */
export const problemsFound = action('[todos] problems', payload<FormErrors>());

// --- one todo ---
export const toggleDone = action('[todos] toggle done', payload<ITodo>());
/** First click arms, the second (while armed) deletes. */
export const deleteTodo = action('[todos] delete', payload<string>());
export const disarm = action('[todos] disarm');

/**
 * A todo changed on this device (an answer of the API), shown at once;
 * another device's change comes through the cache (`changed` -> `watch`).
 * Applied idempotently.
 */
export const todoChanged = action(
  '[todos] changed',
  payload<{ todo: ITodo; deleted: boolean }>(),
);
export const failed = action(
  '[todos] failed',
  payload<{ message: string; id?: string }>(),
);

/** Every action of the todos store (its public `dispatch` takes these). */
export type TodosAction = ReturnType<
  | typeof enterTodos
  | typeof todosLoaded
  | typeof setTab
  | typeof openForm
  | typeof closeForm
  | typeof setDraft
  | typeof saveTodo
  | typeof todoSaved
  | typeof problemsFound
  | typeof toggleDone
  | typeof deleteTodo
  | typeof disarm
  | typeof todoChanged
  | typeof failed
>;
