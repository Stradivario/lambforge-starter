import {
  FormErrors,
  formInput,
  FormValues,
  initialValues,
  Lang,
  validateForm,
} from '@starter/shared';

import { defOf } from '@core/forms';
import type { IFormDefinition, ITodo, ITodoInput } from '@introspection/index';

/** The tabs of the list. */
export const TODO_TABS = ['open', 'done', 'all'] as const;
export type TodosTab = (typeof TODO_TABS)[number];

/**
 * The todos feature - one store (`TodosStore`): the person's todos, and the
 * form that adds / edits one (defined by the API: `form(name: "todo")`).
 */
export interface TodosState {
  /** null = not loaded yet. In the API's order (open first, nearest due). */
  todos: ITodo[] | null;
  tab: TodosTab;
  /** The form as the API defines it; null = not loaded. */
  form: IFormDefinition | null;
  /** The form is shown: '' = closed, 'new', or the id being edited. */
  editing: string;
  /** The form's values, by field name. */
  draft: FormValues;
  /** Field -> what is wrong with it (the shared rules, as the API checks). */
  problems: FormErrors;
  saving: boolean;
  /** Todos being ticked / deleted. */
  busy: string[];
  /** The todo whose "Delete" was clicked once ('' = none). */
  armed: string;
  /** What the API refused, in its own words. */
  error: string;
}

export const initialTodosState: TodosState = {
  todos: null,
  tab: 'open',
  form: null,
  editing: '',
  draft: {},
  problems: {},
  saving: false,
  busy: [],
  armed: '',
  error: '',
};

/** A draft for a new todo (the form's starting values) or an existing one. */
export const draftOf = (
  form: IFormDefinition | null,
  todo?: ITodo | null,
): FormValues => ({
  ...(form ? initialValues(defOf(form)) : {}),
  ...(todo
    ? {
        title: todo.title,
        notes: todo.notes ?? '',
        priority: todo.priority,
        dueDate: todo.dueDate ?? '',
        remind: todo.remind,
      }
    : {}),
});

/**
 * The ONE rule of the form - the shared `validateForm`, which the API runs
 * too: the component shows its answer, the reducer and the effect act on it.
 */
export const todoProblems = (
  form: IFormDefinition | null,
  draft: FormValues,
  lang: Lang,
): FormErrors => (form ? validateForm(defOf(form), draft, lang) : {});

/**
 * What the API gets. A NEW todo: the filled fields. An edit: every field of
 * the form - an emptied due date must reach the API as "none" ('').
 */
export const toTodoInput = (
  form: IFormDefinition,
  draft: FormValues,
  isNew: boolean,
): ITodoInput => {
  const input = formInput(defOf(form), draft) as Record<string, unknown>;
  if (!isNew) {
    input.notes = input.notes ?? '';
    input.dueDate = input.dueDate ?? '';
    input.remind = !!draft.remind;
  }
  return input as unknown as ITodoInput;
};

export const todosOfTab = (todos: ITodo[], tab: TodosTab): ITodo[] =>
  tab === 'all'
    ? todos
    : todos.filter((t) => (tab === 'done' ? t.done : !t.done));
