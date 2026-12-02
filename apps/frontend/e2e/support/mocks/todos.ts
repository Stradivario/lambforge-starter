import type { ITodo } from '../../../src/app/@introspection';
import type { Resolver } from '../graphql-mock';
import { todo } from './factories';

/** The `todos` domain, mocked: one resolver per root field. */
export const todosResolvers: Record<string, Resolver> = {
  todos: ({ openOnly }, state) =>
    state.todos.filter((t) => !openOnly || !t.done),
  todo: ({ id }, state) => state.todos.find((t) => t.id === id) ?? null,
  createTodo: ({ input }, state) => {
    const created = todo({
      ...(input as Partial<ITodo>),
      id: `t-new-${state.todos.length + 1}`,
    });
    state.todos = [created, ...state.todos];
    return created;
  },
  updateTodo: ({ id, input }, state) => {
    const found = state.todos.find((t) => t.id === id)!;
    Object.assign(found, input, {
      dueDate: (input as { dueDate?: string }).dueDate || null,
    });
    return found;
  },
  setTodoDone: ({ id, done }, state) => {
    const found = state.todos.find((t) => t.id === id)!;
    found.done = !!done;
    found.doneAt = done ? '2026-12-01T10:00:00.000Z' : null;
    return found;
  },
  deleteTodo: ({ id }, state) => {
    state.todos = state.todos.filter((t) => t.id !== id);
    return true;
  },
};

/** A `TodoChanged` payload, as the API pushes it (another device). */
export const todoChangedEvent = (t: ITodo, deleted = false): object => ({
  todoChanged: { __typename: 'TodoChange', deleted, todo: t },
});
