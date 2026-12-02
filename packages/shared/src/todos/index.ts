/**
 * The rules of the example domain - pure, so the API and the page run the
 * same code (the list's order, "is it due?"). Replace this folder with your
 * own domain's rules (skill `add-feature`).
 */
export const TODO_PRIORITIES = ['LOW', 'NORMAL', 'HIGH'] as const;
export type TodoPriority = (typeof TODO_PRIORITIES)[number];

/** What the rules need of a todo (the generated `ITodo` has all of it). */
export interface TodoFacts {
  done: boolean;
  dueDate?: string | null;
  priority: string;
  createdAt: string;
}

const RANK: Record<string, number> = { HIGH: 0, NORMAL: 1, LOW: 2 };

/** Whole days from `today` to `date` (both `YYYY-MM-DD`); negative = past. */
export const daysUntil = (date: string, today: string): number =>
  Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86_400_000,
  );

/** Open, with a due date at most `days` away (or already passed). */
export const isDue = (todo: TodoFacts, today: string, days = 1): boolean =>
  !todo.done && !!todo.dueDate && daysUntil(todo.dueDate, today) <= days;

export const isOverdue = (todo: TodoFacts, today: string): boolean =>
  !todo.done && !!todo.dueDate && todo.dueDate < today;

/**
 * The list's order: open before done; then the nearest due date (none last),
 * the higher priority, the newest.
 */
export const byUrgency = (a: TodoFacts, b: TodoFacts): number =>
  Number(a.done) - Number(b.done) ||
  (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
  (RANK[a.priority] ?? 1) - (RANK[b.priority] ?? 1) ||
  b.createdAt.localeCompare(a.createdAt);
