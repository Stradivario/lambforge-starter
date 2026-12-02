import { expect, test } from '@playwright/test';

import {
  callsOf,
  installGraphQLMock,
  makeMockState,
  notification,
  notificationEvent,
  trackErrors,
} from './support/graphql-mock';

const inbox = () => [
  notification({
    id: 'n3',
    count: 2,
    subject: 'Renew the domain',
    dueDate: '2026-12-14',
    link: '/',
    createdAt: '2026-12-01T09:00:00.000Z',
  }),
  notification({
    id: 'n2',
    type: 'ANNOUNCEMENT',
    actor: 'The team',
    subject: 'Welcome',
    detail: 'Thanks for trying the app.',
    count: null,
    dueDate: null,
    link: '/profile',
    createdAt: '2026-11-30T16:20:00.000Z',
  }),
  notification({
    id: 'n1',
    type: 'TEST',
    subject: null,
    count: null,
    dueDate: null,
    link: '/profile',
    read: true,
    createdAt: '2026-11-30T05:00:00.000Z',
  }),
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'en'));
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));
});

test('the inbox lists every notification by day, and the unread ones on their tab', async ({
  page,
}) => {
  const errors = trackErrors(page);
  const state = makeMockState({ notifications: inbox() });
  await installGraphQLMock(page, state);
  await page.goto('/notifications');

  const rows = page.getByTestId('notifications-row');
  await expect(rows).toHaveCount(3);
  await expect(page.getByTestId('notifications-unread')).toHaveText('2 unread');
  await expect(page.getByTestId('notifications-day')).toHaveText([
    'Today · 01.12.2026',
    '30.11.2026',
  ]);
  // rendered from the facts, in the reader's language
  await expect(rows.nth(0)).toContainText('2 todos are due');
  await expect(rows.nth(0)).toContainText(
    '2 of your todos are due soon or overdue. The nearest: Renew the domain, due 14.12.2026.',
  );
  await expect(rows.nth(0)).toHaveAttribute('href', '/');
  // an announcement shows what a person wrote, as is
  await expect(rows.nth(1)).toContainText('Welcome');
  await expect(rows.nth(1)).toContainText('Thanks for trying the app.');
  await expect(rows.nth(2)).toContainText('Notifications work');
  await expect(page.getByTestId('notifications-dot')).toHaveCount(2);
  await expect(rows.nth(2).getByTestId('notifications-dot')).toHaveCount(0);

  await page.getByTestId('notifications-tab-UNREAD').click();
  await expect(rows).toHaveCount(2);
  await page.getByTestId('notifications-tab-ALL').click();
  await expect(rows).toHaveCount(3);
  // the page asked for nothing of its own and changed nothing
  expect(state.operations.filter((o) => o === 'Notifications')).toHaveLength(1);
  expect(state.calls).toEqual([]);
  expect(errors).toEqual([]);
});

test('opening a notification marks it read and goes where it points', async ({
  page,
}) => {
  const state = makeMockState({ notifications: inbox() });
  await installGraphQLMock(page, state);
  await page.goto('/notifications');

  await page
    .getByTestId('notifications-row')
    .filter({ hasText: 'Thanks for trying the app.' })
    .click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect
    .poll(() => state.calls)
    .toEqual([
      { operationName: 'MarkNotificationRead', variables: { id: 'n2' } },
    ]);
  // the bell of the shell counts the same inbox
  await expect(page.getByTestId('unread')).toHaveText('1');
});

test('opening one that was already read sends nothing', async ({ page }) => {
  const state = makeMockState({ notifications: inbox() });
  await installGraphQLMock(page, state);
  await page.goto('/notifications');

  await page
    .getByTestId('notifications-row')
    .filter({ hasText: 'Notifications work' })
    .click();
  await expect(page).toHaveURL(/\/profile$/);
  expect(state.calls).toEqual([]);
});

test('marks all as read', async ({ page }) => {
  const state = makeMockState({ notifications: inbox() });
  await installGraphQLMock(page, state);
  await page.goto('/notifications');

  await page.getByTestId('notifications-mark-all').click();
  await expect
    .poll(() => callsOf(state, 'MarkAllNotificationsRead'))
    .toEqual([{ operationName: 'MarkAllNotificationsRead', variables: {} }]);
  await expect(page.getByTestId('notifications-unread')).toHaveText('0 unread');
  await expect(page.getByTestId('notifications-dot')).toHaveCount(0);
  // nothing left to mark
  await expect(page.getByTestId('notifications-mark-all')).toHaveCount(0);
  await expect(page.getByTestId('notifications-row')).toHaveCount(3);

  await page.getByTestId('notifications-tab-UNREAD').click();
  await expect(page.getByTestId('notifications-empty')).toHaveText(
    'You have read everything.',
  );
});

test('a notification that arrives live appears on top', async ({ page }) => {
  const state = makeMockState({ notifications: inbox() });
  await installGraphQLMock(page, state);
  await page.goto('/notifications');
  const rows = page.getByTestId('notifications-row');
  await expect(rows).toHaveCount(3);
  await expect
    .poll(() => state.subscriptions)
    .toContain('NotificationReceived');

  state.push(
    'NotificationReceived',
    notificationEvent(
      notification({
        id: 'n4',
        type: 'ANNOUNCEMENT',
        subject: 'Maintenance tonight',
        detail: '22:00-23:00',
        link: '/notifications',
        createdAt: '2026-12-01T09:59:00.000Z',
      }),
    ),
  );
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText('Maintenance tonight');
  await expect(rows.first().getByTestId('notifications-dot')).toBeVisible();
  await expect(page.getByTestId('notifications-unread')).toHaveText('3 unread');
  // it joined today's group, no new one
  await expect(page.getByTestId('notifications-day')).toHaveCount(2);
});

test('a refused socket connects again, says who it is, and the bell catches up', async ({
  page,
}) => {
  // the first connect is refused - as an expired token was, until now
  const state = makeMockState({ notifications: inbox(), refuseSockets: 1 });
  await installGraphQLMock(page, state);
  await page.goto('/notifications');
  await expect(page.getByTestId('notifications-row')).toHaveCount(3);

  // it connects again by itself and listens
  await expect.poll(() => state.socketInits.length).toBeGreaterThan(1);
  await expect
    .poll(() => state.subscriptions)
    .toContain('NotificationReceived');
  // every connect sends the language (and, signed in, a fresh token)
  expect(state.socketInits.at(-1)).toMatchObject({ 'x-lang': 'en' });
  // what arrived while it was down: the bell is read again AFTER the reconnect
  await expect
    .poll(() => state.operations.slice(state.socketInitAt[1]))
    .toContain('Notifications');

  state.push(
    'NotificationReceived',
    notificationEvent(
      notification({
        id: 'n4',
        subject: 'Pay the invoice',
        createdAt: '2026-12-01T09:59:00.000Z',
      }),
    ),
  );
  await expect(page.getByTestId('notifications-row')).toHaveCount(4);
});

test('an empty inbox says so', async ({ page }) => {
  await installGraphQLMock(page, makeMockState());
  await page.goto('/notifications');
  await expect(page.getByTestId('notifications-empty')).toHaveText(
    'No notifications yet.',
  );
  await expect(page.getByTestId('notifications-mark-all')).toHaveCount(0);
});
