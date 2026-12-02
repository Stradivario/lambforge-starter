import type { ITodo } from '@introspection/index';

import {
  deleteTodo,
  disarm,
  enterTodos,
  failed,
  openForm,
  problemsFound,
  setDraft,
  todoChanged,
  todoSaved,
  todosLoaded,
  toggleDone,
} from './todos-actions';
import { todosReducer } from './todos-reducer';
import { initialTodosState, todosOfTab, TodosState } from './todos-state';

const todo = (o: Partial<ITodo> = {}): ITodo =>
  ({
    id: 't1',
    title: 'Renew the domain',
    notes: null,
    priority: 'NORMAL',
    dueDate: null,
    remind: true,
    done: false,
    doneAt: null,
    overdue: false,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    ...o,
  }) as ITodo;

/**
 * The reducer is pure: the whole state machine of the page is tested here,
 * without a browser. The model for a feature's reducer spec.
 */
describe('todosReducer', () => {
  const reduce = (state: TodosState, ...actions: { type: string }[]) =>
    actions.reduce((s, a) => todosReducer(s, a as never), state);
  const loaded = reduce(
    initialTodosState,
    todosLoaded({
      todos: [todo({ id: 'a', dueDate: '2026-12-05' }), todo({ id: 'b' })],
      form: null,
    }),
  );

  it('a change - from the API or another device - is applied once, in order', () => {
    const added = reduce(
      loaded,
      todoChanged({
        todo: todo({ id: 'c', dueDate: '2026-12-02' }),
        deleted: false,
      }),
    );
    // the nearest due date first
    expect(added.todos?.map((t) => t.id)).toEqual(['c', 'a', 'b']);
    // the same change again (API answer + socket) changes nothing new
    const again = reduce(
      added,
      todoChanged({
        todo: todo({ id: 'c', dueDate: '2026-12-02' }),
        deleted: false,
      }),
    );
    expect(again.todos?.map((t) => t.id)).toEqual(['c', 'a', 'b']);
    const gone = reduce(
      added,
      todoChanged({ todo: todo({ id: 'a' }), deleted: true }),
    );
    expect(gone.todos?.map((t) => t.id)).toEqual(['c', 'b']);
  });

  it('a toggle is busy until its answer arrives; a failure frees it and says why', () => {
    const busy = reduce(loaded, toggleDone(todo({ id: 'a' })));
    expect(busy.busy).toEqual(['a']);
    const done = reduce(
      busy,
      todoChanged({ todo: todo({ id: 'a', done: true }), deleted: false }),
    );
    expect(done.busy).toEqual([]);
    expect(todosOfTab(done.todos!, 'done').map((t) => t.id)).toEqual(['a']);
    const refused = reduce(busy, failed({ message: 'No', id: 'a' }));
    expect(refused).toMatchObject({ busy: [], error: 'No' });
  });

  it('delete takes two clicks; disarm forgets the first', () => {
    const armed = reduce(loaded, deleteTodo('a'));
    expect(armed).toMatchObject({ armed: 'a', busy: [] });
    expect(reduce(armed, disarm()).armed).toBe('');
    expect(reduce(armed, deleteTodo('a'))).toMatchObject({
      armed: '',
      busy: ['a'],
    });
    // nothing armed: disarm returns the same state (no re-render)
    expect(reduce(loaded, disarm())).toBe(loaded);
  });

  it('the form: open, edit, problems, saved; entering the page closes it', () => {
    const open = reduce(loaded, openForm('a'), setDraft({ title: '' }));
    expect(open).toMatchObject({ editing: 'a', draft: { title: '' } });
    const wrong = reduce(
      open,
      problemsFound({ title: 'Say what needs doing.' }),
    );
    expect(wrong.problems).toEqual({ title: 'Say what needs doing.' });
    // fixing the field clears its problem
    expect(reduce(wrong, setDraft({ title: 'x' })).problems).toEqual({});
    const saved = reduce(open, todoSaved(todo({ id: 'a', title: 'x' })));
    expect(saved.editing).toBe('');
    expect(saved.todos?.find((t) => t.id === 'a')?.title).toBe('x');
    expect(reduce(open, enterTodos()).editing).toBe('');
  });
});
