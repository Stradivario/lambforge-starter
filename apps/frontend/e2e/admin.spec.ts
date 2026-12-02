import { expect, test } from '@playwright/test';

import {
  adminEvent,
  adminUser,
  callsOf,
  installGraphQLMock,
  makeMockState,
  me,
} from './support/graphql-mock';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'en'));
});

test('the admin panel: counts, people, the outbox with a redelivery', async ({
  page,
}) => {
  const state = makeMockState({
    me: me('ADMIN'),
    adminUsers: [adminUser({ name: 'Bob', todos: 3 })],
    adminEvents: [
      adminEvent({ id: 'e1', status: 'FAILED', error: 'push service down' }),
    ],
  });
  await installGraphQLMock(page, state);
  await page.goto('/admin');

  await expect(page.getByTestId('admin-tile-people')).toContainText('3');
  await expect(page.getByTestId('admin-tile-notificationsFailed')).toHaveClass(
    /bad/,
  );

  await page.getByTestId('admin-tab-users').click();
  await expect(page.getByTestId('admin-user')).toContainText('Bob');

  await page.getByTestId('admin-tab-notifications').click();
  await page.getByTestId('admin-redeliver').click();
  await expect(page.getByTestId('admin-event')).toHaveAttribute(
    'data-status',
    'DONE',
  );
  expect(callsOf(state, 'AdminRedeliverNotification')).toEqual([
    { operationName: 'AdminRedeliverNotification', variables: { id: 'e1' } },
  ]);
});

test('an announcement goes through the backend-defined form', async ({
  page,
}) => {
  const state = makeMockState({
    me: me('ADMIN'),
    adminUsers: [
      adminUser({ userId: 'u1', name: 'Bob' }),
      adminUser({ userId: 'u2', name: 'Cleo' }),
    ],
  });
  await installGraphQLMock(page, state);
  await page.goto('/admin');
  await page.getByTestId('admin-tab-announce').click();

  // "One person" shows the person field (visibleWhen), filled from the list
  await expect(page.getByTestId('announce-userId')).toHaveCount(0);
  await page.getByTestId('announce-audience').selectOption('ONE');
  await page.getByTestId('admin-announce-send').click();
  await expect(page.getByTestId('announce-error-userId')).toHaveText(
    'Choose one.',
  );
  expect(callsOf(state, 'AdminAnnounce')).toEqual([]);

  await page.getByTestId('announce-userId').selectOption('u2');
  await page.getByTestId('announce-title').fill('Hello');
  await page.getByTestId('announce-body').fill('Welcome aboard');
  await page.getByTestId('admin-announce-send').click();
  await expect(page.getByTestId('admin-announce-sent')).toHaveText(
    'Sent to 1.',
  );
  expect(callsOf(state, 'AdminAnnounce')[0].variables).toEqual({
    input: {
      audience: 'ONE',
      userId: 'u2',
      title: 'Hello',
      body: 'Welcome aboard',
    },
  });
});
