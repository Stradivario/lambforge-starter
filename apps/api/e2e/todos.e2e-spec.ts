import { ApiServer, startApi } from './support/api-server';
import { jobsEnv, runScheduler, withNats } from './support/jobs';
import {
  CREATE_TODO,
  DELETE_TODO,
  people,
  SET_DONE,
  TODOS,
  uid,
  UPDATE_TODO,
} from './support/scenario';
import { startTokenIssuer, TokenIssuer } from './support/token-issuer';

interface Todo {
  id: string;
  title: string;
  priority: string;
  dueDate: string | null;
  done: boolean;
  overdue: boolean;
}

/**
 * The example domain end to end: the form's rules enforced by the API, a
 * person's todos only theirs, the audit trail, and the daily reminder that
 * goes through the notification pipeline. "Today" is frozen at 1 Dec 2026.
 */
describe('todos', () => {
  let issuer: TokenIssuer;
  let api: ApiServer;
  // NATS when E2E_NATS_URI is set: the scheduler asks the daily job over it
  const jobs = jobsEnv();
  beforeAll(async () => {
    issuer = await startTokenIssuer();
    api = await startApi('local', {
      ...issuer.env,
      ...jobs,
      FIXED_TODAY: '2026-12-01',
    });
  });
  afterAll(async () => {
    await api?.stop();
    await issuer?.stop();
  });

  it('adds, changes, ticks off and deletes - checked with the shared form', async () => {
    const ada = people(api, issuer)(uid('ada'));
    expect(await ada.refused(CREATE_TODO, { input: { title: ' ' } })).toBe(
      'Say what needs doing.',
    );
    expect(
      await ada.refused(CREATE_TODO, {
        input: { title: 'Ship', dueDate: '2026-02-30' },
      }),
    ).toBe('Enter a date (YYYY-MM-DD).');

    const { createTodo } = await ada<{ createTodo: Todo }>(CREATE_TODO, {
      input: { title: ' Renew the domain ', dueDate: '2026-11-30' },
    });
    expect(createTodo).toMatchObject({
      title: 'Renew the domain',
      priority: 'NORMAL',
      done: false,
      overdue: true,
    });
    await ada(CREATE_TODO, {
      input: { title: 'Plan the launch', priority: 'HIGH' },
    });

    const { updateTodo } = await ada<{ updateTodo: Todo }>(UPDATE_TODO, {
      id: createTodo.id,
      input: { dueDate: '2026-12-10' },
    });
    expect(updateTodo).toMatchObject({ dueDate: '2026-12-10', overdue: false });
    await ada(SET_DONE, { id: createTodo.id, done: true });

    const { todos } = await ada<{ todos: Todo[] }>(TODOS);
    // open first, the done one last
    expect(todos.map((t) => [t.title, t.done])).toEqual([
      ['Plan the launch', false],
      ['Renew the domain', true],
    ]);
    expect(
      (await ada<{ todos: Todo[] }>(TODOS, { openOnly: true })).todos,
    ).toHaveLength(1);

    expect(await ada(DELETE_TODO, { id: createTodo.id })).toEqual({
      deleteTodo: true,
    });
    const { activity } = await ada<{ activity: { action: string }[] }>(
      '{ activity { action subject } }',
    );
    // ("today" is frozen, so every entry has the same time: no order)
    expect(activity.map((a) => a.action).sort()).toEqual([
      'TODO_CREATED',
      'TODO_CREATED',
      'TODO_DELETED',
      'TODO_DONE',
      'TODO_UPDATED',
    ]);
  });

  it('a person\'s todos are theirs: another person\'s answer "not found"', async () => {
    const as = people(api, issuer);
    const [ada, eve] = [as(uid('ada')), as(uid('eve'))];
    const { createTodo } = await ada<{ createTodo: Todo }>(CREATE_TODO, {
      input: { title: 'Mine' },
    });
    expect((await eve<{ todos: Todo[] }>(TODOS)).todos).toEqual([]);
    for (const [query, variables] of [
      ['query ($id: String!) { todo(id: $id) { id } }', { id: createTodo.id }],
      [SET_DONE, { id: createTodo.id, done: true }],
      [DELETE_TODO, { id: createTodo.id }],
    ] as const) {
      expect(await eve.refused(query, variables)).toBe(
        'The todo was not found - it may have been removed.',
      );
    }
  });

  // asked over NATS like the deployed scheduler: needs E2E_NATS_URI (`npm run infra`)
  withNats(
    'the daily job reminds of what is due - once a day, through the pipeline',
    async () => {
      const id = uid('ada');
      const ada = people(api, issuer)(id);
      await ada('{ me { viewer { id } } }');
      await ada(CREATE_TODO, {
        input: { title: 'Pay the invoice', dueDate: '2026-12-02' },
      });
      await ada(CREATE_TODO, {
        input: { title: 'Overdue', dueDate: '2026-11-20' },
      });
      await ada(CREATE_TODO, {
        input: { title: 'Later', dueDate: '2026-12-20' },
      });
      await ada(CREATE_TODO, {
        input: { title: 'Quiet', dueDate: '2026-12-01', remind: false },
      });

      // the scheduler lambda's own code, over NATS (request / reply)
      const run = () => runScheduler(jobs);
      const first = await run();
      expect(first.daily.date).toBe('2026-12-01');
      expect(first.daily.reminders).toBeGreaterThanOrEqual(1);

      const inbox = await ada<{
        notifications: {
          items: { type: string; count: number; subject: string }[];
        };
      }>('{ notifications { items { type count subject } } }');
      expect(inbox.notifications.items).toEqual([
        { type: 'TODOS_DUE', count: 2, subject: 'Overdue' },
      ]);
      // a second run the same day tells nobody again
      await run();
      expect(
        (
          await ada<{ notifications: { items: unknown[] } }>(
            '{ notifications { items { type } } }',
          )
        ).notifications.items,
      ).toHaveLength(1);
    },
  );
});
