import { expect, test } from '@playwright/test';

import {
  GUEST,
  installGraphQLMock,
  makeMockState,
  trackErrors,
} from './support/graphql-mock';

test('the landing page is public and leads to the notes', async ({ page }) => {
  const errors = trackErrors(page);
  await installGraphQLMock(page, makeMockState({ viewer: GUEST }));
  await page.goto('/');

  await expect(page.getByTestId('home')).toBeVisible();
  // a guest sees the page itself, not a sign-in card
  await expect(page.getByTestId('sign-in')).toHaveCount(0);

  await page.getByTestId('open-notes').click();
  await expect(page).toHaveURL(/\/notes$/);
  expect(errors).toEqual([]);
});

test('an unknown address shows the not-found page', async ({ page }) => {
  await installGraphQLMock(page, makeMockState());
  await page.goto('/no-such-page');
  await expect(page.getByTestId('not-found')).toBeVisible();
});
