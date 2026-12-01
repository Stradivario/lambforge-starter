---
name: e2e-tests
description: Write, run and debug the Playwright browser e2e suite in apps/frontend/e2e - a real dev server and browser with GraphQL mocked per test (e2e/support/graphql-mock.ts), desktop + phone projects, data-testid hooks, asserting the exact payload sent. USE WHEN adding or changing UI behaviour, when a browser spec fails or flakes, or when asked to test something in the browser.
---

# Browser e2e (Playwright)

Guide: `docs/handbook/05-testing.md`. Config: `apps/frontend/playwright.config.ts`.

```bash
npm run e2e:frontend                                        # all, desktop + phone
npx nx e2e frontend -- notes.spec.ts --project=desktop      # one area
npx nx e2e frontend -- -g "creates a note"                  # one test
```

Playwright starts Parcel on :1234 itself, or reuses the one already running.
No API, no database, no sign-in: GraphQL is mocked.

## Pattern

```ts
const state = makeMockState({ notes: [NOTE] });       // viewer = ADA (a USER)
await installGraphQLMock(page, state);
await page.goto('/notes');
await page.getByTestId('note-save').click();
await expect.poll(() => state.calls.length).toBe(1);
expect(state.calls[0]).toEqual({ operationName: 'CreateNote', variables: {...} });
```

A new operation: add its `case` to `e2e/support/graphql-mock.ts` (match the
OPERATION NAME in the `.graphql` document, e.g. `query Notes`).

## Rules that save hours

- Return every field the document selects (null included) with `__typename`,
  or Apollo drops the result ("Missing field" in the console).
- An operation the mock does not know fails with `e2e mock: unknown operation`
  - it never reaches a real API.
- Assert the exact payload (`state.calls`), not just that a request happened.
- Wait with `expect.poll` / web-first assertions, never `waitForTimeout`.
- Drive through `data-testid`; Playwright pierces open shadow roots.
- Subscriptions are mocked too (the WebSocket): `state.subscriptions` lists
  the open ones, `state.push('NoteEvents', noteEvent('CREATED', note))`
  delivers an event as the server would.
- A guest: `makeMockState({ viewer: GUEST })`. A failing API:
  `fail: { DeleteNote: 'message' }`.
- `trackErrors(page)` before `goto`, `expect(errors).toEqual([])` at the end.
- Every spec runs at phone width too: fix overflow, do not skip the project.

## Failures

- Trace: `npx playwright show-trace apps/frontend/test-results/<test>/trace.zip`.
- `Executable doesn't exist`: `npx playwright install chromium` (the browser
  build is tied to the pinned `@playwright/test` version).
- Blank page / "Cannot find module" after adding files: `npx nx clean frontend`.
- Real sign-in cannot be driven headlessly: the role comes from the mocked
  `Viewer` operation. A deployed site: `E2E_BASE_URL=https://... npm run e2e:frontend`
  (only the anonymous specs make sense there).
