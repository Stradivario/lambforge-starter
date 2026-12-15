import { expect, test } from '@playwright/test';

import {
  callsOf,
  installGraphQLMock,
  makeMockState,
  todo,
  trackErrors,
} from './support/graphql-mock';

const list = () => [
  todo({
    id: 't1',
    title: 'Renew the domain',
    dueDate: '2026-11-30',
    overdue: true,
    priority: 'HIGH',
  }),
  todo({ id: 't2', title: 'Plan the launch', dueDate: '2026-12-04' }),
  todo({ id: 't3', title: 'Write the README', done: true }),
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'en'));
  // the deadlines are judged against "today"
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));
});

test('lists the open todos first, with their deadlines; tabs for done and all', async ({
  page,
}) => {
  const errors = trackErrors(page);
  const state = makeMockState({ todos: list() });
  await installGraphQLMock(page, state);
  await page.goto('/');

  const items = page.getByTestId('todos-item');
  await expect(items).toHaveCount(2);
  // the list and the form came in ONE request
  expect(state.operations).toContain('todos');
  const late = items.filter({ hasText: 'Renew the domain' });
  await expect(late.getByTestId('todos-deadline')).toHaveText('1 d late');
  await expect(late.getByTestId('todos-priority')).toHaveText('High');
  await expect(
    items.filter({ hasText: 'Plan the launch' }).getByTestId('todos-deadline'),
  ).toHaveText('3 d left');

  await page.getByTestId('todos-tab-done').click();
  await expect(items).toHaveCount(1);
  await expect(items).toContainText('Write the README');
  await page.getByTestId('todos-tab-all').click();
  await expect(items).toHaveCount(3);
  expect(state.calls).toEqual([]);
  expect(errors).toEqual([]);
});

test('adds a todo: the form is checked before any call, only filled fields are sent', async ({
  page,
}) => {
  const state = makeMockState();
  await installGraphQLMock(page, state);
  await page.goto('/');
  await expect(page.getByTestId('todos-empty')).toBeVisible();

  await page.getByTestId('todos-new').click();
  await page.getByTestId('todos-save').click();
  // the shared rules, in the browser: nothing was sent
  await expect(page.getByTestId('todo-form-error-title')).toHaveText(
    'Say what needs doing.',
  );
  expect(callsOf(state, 'CreateTodo')).toEqual([]);

  await page.getByTestId('todo-form-title').fill('Ship the starter');
  await page.getByTestId('todo-form-dueDate').fill('2026-12-05');
  await page.getByTestId('todos-save').click();
  await expect(page.getByTestId('todos-item')).toHaveCount(1);
  await expect(page.getByTestId('todos-form')).toHaveCount(0);
  expect(callsOf(state, 'CreateTodo')).toEqual([
    {
      operationName: 'CreateTodo',
      variables: {
        input: {
          title: 'Ship the starter',
          priority: 'NORMAL',
          dueDate: '2026-12-05',
          remind: true,
        },
      },
    },
  ]);
});

test('ticks a todo off and deletes one in two clicks', async ({ page }) => {
  const state = makeMockState({ todos: list() });
  await installGraphQLMock(page, state);
  await page.goto('/');
  const items = page.getByTestId('todos-item');
  await expect(items).toHaveCount(2);

  await items.first().getByTestId('todos-toggle').click();
  await expect(items).toHaveCount(1);
  expect(callsOf(state, 'SetTodoDone')[0].variables).toEqual({
    id: 't1',
    done: true,
  });

  const del = items.first().getByTestId('todos-delete');
  await del.click();
  await expect(del).toHaveText(/Delete it\?/);
  expect(callsOf(state, 'DeleteTodo')).toEqual([]);
  await del.click();
  await expect(items).toHaveCount(0);
  expect(callsOf(state, 'DeleteTodo')).toEqual([
    { operationName: 'DeleteTodo', variables: { id: 't2' } },
  ]);
});

test('a change on another device shows up without a refresh', async ({
  page,
}) => {
  const state = makeMockState({ todos: list() });
  await installGraphQLMock(page, state);
  await page.goto('/');
  const items = page.getByTestId('todos-item');
  await expect(items).toHaveCount(2);
  await expect.poll(() => state.subscriptions).toContain('Changed');

  // the phone adds one: only "Todo t9 created" comes - the page reads it
  state.todos = [todo({ id: 't9', title: 'Added on the phone' }), ...list()];
  state.changed('Todo', 'CREATED', ['t9']);
  await expect(items).toHaveCount(3);
  // ...and ticks another off; the same event twice changes nothing
  state.todos = state.todos.map((t) =>
    t.id === list()[1].id ? { ...t, done: true } : t,
  );
  state.changed('Todo', 'UPDATED', [list()[1].id]);
  state.changed('Todo', 'UPDATED', [list()[1].id]);
  await expect(items).toHaveCount(2);
  state.todos = state.todos.filter((t) => t.id !== list()[0].id);
  state.changed('Todo', 'DELETED', [list()[0].id]);
  await expect(items).toHaveCount(1);
  await expect(items).toContainText('Added on the phone');
});
