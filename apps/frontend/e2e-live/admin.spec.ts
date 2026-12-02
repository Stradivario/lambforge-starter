import { expect, test } from '@playwright/test';

import { open, signIn, unique } from './support/people';

/**
 * The platform admin panel through the real API. `root@example.com` is the
 * run's PLATFORM_ADMIN_EMAIL (global-setup.ts).
 */
test('a platform admin sees everyone and announces; anyone else is turned away', async ({
  browser,
}) => {
  const id = unique();
  // someone to see: an account with todos
  const bob = await signIn(browser, `bob-${id}`, { name: `Bob ${id}` });
  await bob.graphql('{ me { viewer { id } } }');
  await bob.graphql(
    'mutation ($input: TodoInput!) { createTodo(input: $input) { id } }',
    { input: { title: `Seen ${id}` } },
  );

  const root = await signIn(browser, `root-${id}`, {
    name: 'Root Admin',
    email: 'root@example.com',
  });
  await open(root, '/admin');
  await expect(root.page.getByTestId('admin-title')).toHaveText(
    'Platform admin',
  );
  await expect(root.page.getByTestId('admin-tile-people')).toBeVisible();

  await root.page.getByTestId('admin-tab-users').click();
  await root.page.getByTestId('admin-search').fill(`Bob ${id}`);
  await expect(root.page.getByTestId('admin-user')).toHaveCount(1);
  // counts only - never what a person wrote
  await expect(root.page.getByTestId('admin-user')).not.toContainText(
    `Seen ${id}`,
  );

  // an announcement to Bob, through the backend-defined form
  await root.page.getByTestId('admin-tab-announce').click();
  await root.page.getByTestId('announce-audience').selectOption('ONE');
  await root.page
    .getByTestId('announce-userId')
    .selectOption({ label: `Bob ${id}` });
  await root.page.getByTestId('announce-title').fill(`Hello ${id}`);
  await root.page.getByTestId('announce-body').fill('Welcome aboard');
  await root.page.getByTestId('admin-announce-send').click();
  await expect(root.page.getByTestId('admin-announce-sent')).toHaveText(
    'Sent to 1.',
  );
  const { notifications } = await bob.graphql<{
    notifications: { items: { type: string; subject: string }[] };
  }>('{ notifications { items { type subject } } }');
  expect(notifications.items[0]).toEqual({
    type: 'ANNOUNCEMENT',
    subject: `Hello ${id}`,
  });

  // --- anyone else: no link, and the route sends them home
  await open(bob, '/admin');
  await expect(bob.page).toHaveURL(/\/$/);
});
