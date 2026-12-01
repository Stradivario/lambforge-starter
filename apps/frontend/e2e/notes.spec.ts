import { expect, test } from '@playwright/test';

import {
  GUEST,
  installGraphQLMock,
  makeMockState,
  noteEvent,
  trackErrors,
} from './support/graphql-mock';

const NOTE = {
  id: 'n1',
  title: 'Quarterly VAT',
  body: 'due on the 14th',
  createdAt: '2026-01-10T09:00:00.000Z',
};

test('a guest gets the sign-in card and no notes request is sent', async ({
  page,
}) => {
  const state = makeMockState({ viewer: GUEST, notes: [NOTE] });
  await installGraphQLMock(page, state);
  await page.goto('/notes');

  await expect(page.getByTestId('sign-in')).toBeVisible();
  await expect(page.getByTestId('sign-in-google')).toBeVisible();
  await expect(page.getByTestId('note-form')).toBeHidden();
  expect(state.operations).not.toContain('Notes');
  // ...and a guest opens no subscription
  expect(state.subscriptions).toEqual([]);

  await page.getByTestId('sign-in-submit').click();
  await expect(page.getByTestId('sign-in-error')).toHaveText(
    'Enter your email and password.',
  );
});

test('a signed-in user sees their notes', async ({ page }) => {
  const errors = trackErrors(page);
  await installGraphQLMock(page, makeMockState({ notes: [NOTE] }));
  await page.goto('/notes');

  await expect(page.getByTestId('viewer')).toContainText('Ada Lovelace');
  const note = page.getByTestId('note');
  await expect(note).toHaveCount(1);
  await expect(note).toContainText('Quarterly VAT');
  await expect(note).toContainText('due on the 14th');
  expect(errors).toEqual([]);
});

test('creates a note: the exact payload is sent and the form clears', async ({
  page,
}) => {
  const state = makeMockState({ notes: [NOTE] });
  await installGraphQLMock(page, state);
  await page.goto('/notes');
  await expect(page.getByTestId('note')).toHaveCount(1);

  await page.getByTestId('note-title').fill('Payroll');
  await page.getByTestId('note-body').fill('send by the 25th');
  await page.getByTestId('note-save').click();

  await expect.poll(() => state.calls.length).toBe(1);
  expect(state.calls[0]).toEqual({
    operationName: 'CreateNote',
    variables: { input: { title: 'Payroll', body: 'send by the 25th' } },
  });
  // newest first, and the form is empty again
  await expect(page.getByTestId('note').first()).toContainText('Payroll');
  await expect(page.getByTestId('note')).toHaveCount(2);
  await expect(page.getByTestId('note-title')).toHaveValue('');
  await expect(page.getByTestId('note-body')).toHaveValue('');
});

test('an empty title is refused in the page, without a request', async ({
  page,
}) => {
  const state = makeMockState();
  await installGraphQLMock(page, state);
  await page.goto('/notes');
  await expect(page.getByTestId('notes-empty')).toBeVisible();

  await page.getByTestId('note-save').click();
  await expect(page.getByTestId('notes-error')).toHaveText(
    'A note needs a title.',
  );
  expect(state.calls).toEqual([]);

  // typing clears the message
  await page.getByTestId('note-title').fill('x');
  await expect(page.getByTestId('notes-error')).toHaveCount(0);
});

test('delete asks twice, then sends the id', async ({ page }) => {
  const state = makeMockState({ notes: [NOTE] });
  await installGraphQLMock(page, state);
  await page.goto('/notes');

  const del = page.getByTestId('note-delete');
  await expect(del).toHaveText('Delete');
  await del.click();
  await expect(del).toHaveText('Confirm');
  expect(state.calls).toEqual([]);

  await del.click();
  await expect.poll(() => state.calls.length).toBe(1);
  expect(state.calls[0]).toEqual({
    operationName: 'DeleteNote',
    variables: { id: 'n1' },
  });
  await expect(page.getByTestId('notes-empty')).toBeVisible();
});

test('a refused delete keeps the note and shows the API’s message', async ({
  page,
}) => {
  const state = makeMockState({
    notes: [NOTE],
    fail: { DeleteNote: 'Note "n1" was not found among your notes.' },
  });
  await installGraphQLMock(page, state);
  await page.goto('/notes');

  await page.getByTestId('note-delete').click();
  await page.getByTestId('note-delete').click();

  await expect(page.getByTestId('notes-error')).toHaveText(
    'Note "n1" was not found among your notes.',
  );
  await expect(page.getByTestId('note')).toHaveCount(1);
});

test('live: notes changed on another device appear and disappear', async ({
  page,
}) => {
  const errors = trackErrors(page);
  const state = makeMockState({ notes: [NOTE] });
  await installGraphQLMock(page, state);
  await page.goto('/notes');
  await expect(page.getByTestId('note')).toHaveCount(1);
  // the page subscribed once it knew who the user is
  await expect.poll(() => state.subscriptions).toEqual(['NoteEvents']);

  const elsewhere = {
    id: 'n9',
    title: 'Written on the phone',
    body: '',
    createdAt: '2026-01-11T08:00:00.000Z',
  };
  state.push('NoteEvents', noteEvent('CREATED', elsewhere));
  await expect(page.getByTestId('note')).toHaveCount(2);
  await expect(page.getByTestId('note').first()).toContainText(
    'Written on the phone',
  );

  // the same event again (a reconnect, our own echo) adds nothing
  state.push('NoteEvents', noteEvent('CREATED', elsewhere));
  state.push('NoteEvents', noteEvent('DELETED', NOTE));
  await expect(page.getByTestId('note')).toHaveCount(1);
  await expect(page.getByTestId('note')).toContainText('Written on the phone');
  expect(errors).toEqual([]);
});
