import { expect, test } from '@playwright/test';

import {
  activity,
  installGraphQLMock,
  makeMockState,
  notificationSettings,
} from './support/graphql-mock';

/**
 * "/profile": the person's own notifications. GraphQL is mocked; the
 * browser's permission and push service are real only in the live suite.
 */
test('switching a category off saves the whole list, once per click', async ({
  page,
}) => {
  const state = makeMockState();
  await installGraphQLMock(page, state);
  await page.goto('/profile');
  await page.getByTestId('lang-en').click();

  await expect(page.getByTestId('profile-title')).toBeVisible();
  // tests and system messages are not a choice
  await expect(page.getByTestId('profile-category')).toHaveCount(2);

  await page.getByTestId('profile-email-TODOS').uncheck();
  await expect(page.getByTestId('profile-saved')).toBeVisible();
  expect(state.calls).toEqual([
    {
      operationName: 'SaveNotificationPreferences',
      variables: {
        preferences: [
          { category: 'TODOS', email: false, push: true },
          { category: 'ANNOUNCEMENTS', email: true, push: true },
          { category: 'SYSTEM', email: true, push: true },
        ],
      },
    },
  ]);
  await page.getByTestId('profile-push-ANNOUNCEMENTS').uncheck();
  await expect.poll(() => state.calls.length).toBe(2);
  expect(
    (
      state.calls[1].variables.preferences as {
        category: string;
        push: boolean;
      }[]
    ).find((p) => p.category === 'ANNOUNCEMENTS'),
  ).toEqual({ category: 'ANNOUNCEMENTS', email: true, push: false });
  // what the API answered is what is shown, after a reload too
  await page.reload();
  await expect(page.getByTestId('profile-email-TODOS')).not.toBeChecked();
  await expect(
    page.getByTestId('profile-push-ANNOUNCEMENTS'),
  ).not.toBeChecked();
});

test('no VAPID key on the deployment: the page says push is not set up, a test still goes to the bell', async ({
  page,
}) => {
  const state = makeMockState();
  await installGraphQLMock(page, state);
  await page.goto('/profile');
  await page.getByTestId('lang-en').click();
  await expect(page.getByTestId('profile-device-state')).toHaveAttribute(
    'data-state',
    /off-server|unsupported/,
  );
  await expect(page.getByTestId('profile-push-enable')).toHaveCount(0);
  await page.getByTestId('profile-push-test').click();
  await expect(page.getByTestId('profile-notice')).toContainText(
    'it is in your bell',
  );
  expect(state.calls.map((c) => c.operationName)).toEqual([
    'SendTestNotification',
  ]);
});

test('a device in the list can be removed; the user menu links here', async ({
  page,
}) => {
  const state = makeMockState({
    notificationSettings: notificationSettings({
      devices: [
        {
          __typename: 'PushDevice',
          id: 'd1',
          label: 'Chrome on Android',
          createdAt: '2026-11-20T10:00:00.000Z',
          lastSentAt: '2026-11-30T09:00:00.000Z',
          lastError: null,
        },
      ],
    }),
  });
  await installGraphQLMock(page, state);
  await page.goto('/');
  await page.getByTestId('lang-en').click();
  await page.getByTestId('viewer').click();
  await page.getByTestId('profile-link').click();
  await expect(page).toHaveURL(/\/profile$/);
  const row = page.getByTestId('profile-device-row');
  await expect(row).toContainText('Chrome on Android');
  await row.getByTestId('profile-device-remove').click();
  await expect(page.getByTestId('profile-devices-none')).toBeVisible();
  expect(state.calls).toEqual([
    { operationName: 'DeletePushSubscription', variables: { id: 'd1' } },
  ]);
});

test("the profile shows the person's own audit trail", async ({ page }) => {
  const state = makeMockState({
    activity: [
      activity({ action: 'TODO_DONE', subject: 'Ship it' }),
      activity({ action: 'TODO_CREATED', subject: 'Ship it' }),
    ],
  });
  await installGraphQLMock(page, state);
  await page.goto('/profile');
  await page.getByTestId('lang-en').click();
  const rows = page.getByTestId('profile-activity-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Ticked a todo off');
  await expect(rows.first()).toContainText('Ship it');
});

test('the audit trail stays live: a change elsewhere tells "Activity created"', async ({
  page,
}) => {
  const state = makeMockState({
    activity: [
      activity({ id: 'a1', action: 'TODO_CREATED', subject: 'Ship it' }),
    ],
  });
  await installGraphQLMock(page, state);
  await page.goto('/profile');
  await page.getByTestId('lang-en').click();
  const rows = page.getByTestId('profile-activity-row');
  await expect(rows).toHaveCount(1);
  await expect.poll(() => state.subscriptions).toContain('Changed');

  // done on another device: the audit tells only "Activity a2 created" -
  // the page reads its activity again, nothing else
  const before = state.operations.length;
  state.activity = [
    activity({ id: 'a2', action: 'TODO_DONE', subject: 'Ship it' }),
    ...state.activity,
  ];
  state.changed('Activity', 'CREATED', ['a2']);
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Ticked a todo off');
  expect(state.operations.slice(before)).toEqual(['Activity']);
});
