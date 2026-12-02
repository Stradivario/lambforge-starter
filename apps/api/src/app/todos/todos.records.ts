import type { ITodo } from '@starter/shared';

/**
 * A todo as stored: the generated type + its owner, without what is
 * computed when it is sent (`overdue`). `remindedOn` keeps the daily job
 * from reminding twice a day.
 */
export type TodoRecord = Omit<ITodo, '__typename' | 'overdue'> & {
  userId: string;
  remindedOn: string | null;
};

/** The live channel of ONE person's todos (all their devices listen). */
export const todosChannel = (userId: string) =>
  `todos.${userId.replace(/[^A-Za-z0-9_-]/g, '_')}`;
