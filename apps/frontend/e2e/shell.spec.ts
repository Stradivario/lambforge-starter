import { expect, test } from '@playwright/test';

import {
  GUEST,
  installGraphQLMock,
  makeMockState,
  me,
  notification,
  notificationEvent,
  trackErrors,
} from './support/graphql-mock';

/** Phones get the sidebar as a drawer behind the menu button. */
const openNav = async (page: import('@playwright/test').Page) => {
  // the signed-in shell first (the account button), then the drawer's button
  await expect(page.getByTestId('viewer')).toBeVisible();
  const button = page.getByTestId('menu-button');
  if (await button.isVisible()) await button.click();
};

test('a guest gets the sign-in card, in Bulgarian or English', async ({
  page,
}) => {
  const errors = trackErrors(page);
  const state = makeMockState({ me: GUEST });
  await installGraphQLMock(page, state);
  await page.goto('/');

  // the guard of `/` sends a guest to the sign-in page
  await expect(page).toHaveURL(/\/sign-in\?next=%2F$/);
  await expect(page.getByTestId('sign-in')).toBeVisible();
  await expect(page.getByTestId('nav')).toHaveCount(0);
  await page.getByTestId('lang-en').click();
  await page.getByTestId('sign-in-submit').click();
  await expect(page.getByTestId('sign-in-error')).toHaveText(
    'Enter your email and password.',
  );
  // the same refusal follows the language
  await page.getByTestId('lang-bg').click();
  await expect(page.getByTestId('sign-in-error')).toHaveText(
    'Въведете имейл и парола.',
  );
  // a guest opens no subscription
  expect(state.subscriptions).toEqual([]);
  expect(errors).toEqual([]);
});

test('a page that needs a person sends a guest to sign in, and back after', async ({
  page,
}) => {
  const state = makeMockState({ me: GUEST });
  await installGraphQLMock(page, state);
  // SignedInGuard: nothing of the page is asked as a guest
  await page.goto('/profile?tab=push');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fprofile%3Ftab%3Dpush$/);
  await expect(page.getByTestId('sign-in')).toBeVisible();
  expect(state.operations).not.toContain('NotificationSettings');
  // the admin's page too (AdminGuard)
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fadmin$/);
});

test('the sign-in page sends a signed-in person on to `next` - an in-app path only', async ({
  page,
}) => {
  await installGraphQLMock(page, makeMockState());
  await page.goto('/sign-in?next=%2Fprofile');
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByTestId('viewer')).toBeVisible();
  // another site is never a `next`: home instead
  await page.goto('/sign-in?next=%2F%2Fevil.example');
  await expect(page).toHaveURL(/\/$/);
});

test('the navigation follows the role: the admin panel for platform admins only', async ({
  page,
}) => {
  await installGraphQLMock(page, makeMockState());
  await page.goto('/');
  await openNav(page);
  await expect(page.getByTestId('nav-todos')).toBeVisible();
  await expect(page.getByTestId('nav-notifications')).toBeVisible();
  await expect(page.getByTestId('nav-profile')).toBeVisible();
  // not offered to a USER...
  await expect(page.getByTestId('nav-admin')).toHaveCount(0);
  // ...and its route sends a USER back home
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/$/);
});

test('a platform admin sees the admin panel in the navigation', async ({
  page,
}) => {
  await installGraphQLMock(page, makeMockState({ me: me('ADMIN') }));
  await page.goto('/');
  await openNav(page);
  await page.getByTestId('nav-admin').click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByTestId('admin-title')).toBeVisible();
});

test('every page is reachable, and the language is remembered', async ({
  page,
}) => {
  const state = makeMockState();
  await installGraphQLMock(page, state);
  await page.goto('/');
  await page.getByTestId('lang-bg').click();
  await openNav(page);
  await expect(page.getByTestId('nav-todos')).toHaveText(/Задачи/);
  await page.getByTestId('nav-notifications').click();
  await expect(page).toHaveURL(/\/notifications$/);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'bg');
  // ...and the API is asked in that language
  await expect.poll(() => state.langs.at(-1)).toBe('bg');
});

test('the theme is chosen in the user menu and survives a reload', async ({
  page,
}) => {
  await installGraphQLMock(page);
  await page.goto('/');
  await page.getByTestId('viewer').click();
  await page.getByTestId('theme-forge').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'forge');
  const background = () =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await background()).toBe('rgb(18, 16, 31)');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'forge');
});

test('the bell counts unread notifications and receives new ones live', async ({
  page,
}) => {
  const errors = trackErrors(page);
  const state = makeMockState({
    notifications: [
      notification({
        id: 'n1',
        count: 2,
        subject: 'Renew the domain',
        dueDate: '2026-12-14',
      }),
      notification({
        id: 'n0',
        read: true,
        type: 'ANNOUNCEMENT',
        subject: 'Welcome',
        detail: 'Thanks for trying the app.',
      }),
    ],
  });
  await installGraphQLMock(page, state);
  await page.goto('/');
  await page.getByTestId('lang-en').click();
  await expect(page.getByTestId('unread')).toHaveText('1');
  await expect
    .poll(() => state.subscriptions)
    .toContain('NotificationReceived');

  state.push(
    'NotificationReceived',
    notificationEvent(
      notification({
        id: 'n2',
        type: 'ANNOUNCEMENT',
        subject: 'Maintenance tonight',
        detail: '22:00-23:00',
      }),
    ),
  );
  await expect(page.getByTestId('unread')).toHaveText('2');
  // the same event again (a reconnect) is not counted twice
  state.push(
    'NotificationReceived',
    notificationEvent(notification({ id: 'n2', type: 'ANNOUNCEMENT' })),
  );
  await expect(page.getByTestId('unread')).toHaveText('2');

  await page.getByTestId('bell').click();
  const items = page.getByTestId('notification');
  await expect(items).toHaveCount(3);
  // rendered from the facts, in the reader's language
  await expect(items.nth(1)).toContainText(
    '2 of your todos are due soon or overdue. The nearest: Renew the domain, due 14.12.2026.',
  );
  await page.getByTestId('mark-all-read').click();
  await expect(page.getByTestId('unread')).toHaveCount(0);
  await expect
    .poll(() => state.calls.map((c) => c.operationName))
    .toEqual(['MarkAllNotificationsRead']);
  expect(errors).toEqual([]);
});

test('an open menu never moves the layout', async ({ page }, info) => {
  test.skip(
    info.project.name === 'phone',
    'on a phone the sidebar is a drawer',
  );
  await installGraphQLMock(page);
  await page.goto('/');
  const nav = page.getByTestId('nav');
  await expect(nav).toBeVisible();
  const before = await nav.boundingBox();
  for (const menu of ['bell', 'viewer']) {
    await page.getByTestId(menu).click();
    expect(await nav.boundingBox()).toEqual(before);
    await page.getByTestId('backdrop').click({ position: { x: 5, y: 5 } });
    await expect(page.getByTestId('backdrop')).toHaveCount(0);
  }
});

test('an unknown address shows the not-found page', async ({ page }) => {
  await installGraphQLMock(page);
  await page.goto('/no-such-page');
  await expect(page.getByTestId('not-found')).toBeVisible();
});
