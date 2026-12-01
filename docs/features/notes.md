# Notes (the worked example)

**Status:** live 2026-11-30 · **Feature:** `notes`

A signed-in user writes short notes (title + text), sees their own, newest
first, and deletes them. It exists to show every pattern of the starter in
one small feature: copy it for your first real feature, then delete it
(skill `new-app`).

## How it works

`/notes` (frontend) -> `NotesStore` effects -> `ApiProvider` documents ->
gateway -> API `NotesController` -> `NotesService` -> `NotesRepository`
(MongoDB collection `notes`, or memory).

- The owner is `context.user.id` (the Firebase uid). Every repository method
  takes it; nothing reads or deletes by id alone.
- `validateNote` (`@starter/shared`) is one rule run three times: the store's
  reducer (message without a request), the store's effect (no request for an
  invalid draft) and the service (the API never trusts the client).
- Every change is also published (`NotesEvents`) and reaches the account's
  other tabs and devices through the `noteEvents` subscription
  (`subscriptions.md`).
- Delete is two clicks in the UI (`arm`, then `deleteNote`); an armed button
  disarms after 4 s.

## API

| Field | Type | Who |
|---|---|---|
| `notes` | `[Note!]!` | USER |
| `createNote(input: NoteInput!)` | `Note!` | USER |
| `deleteNote(id: String!)` | `Boolean!` | USER |
| `noteEvents` (subscription) | `NoteEvent!` | USER |

`Note { id, title, body, createdAt }` (all non-null, `createdAt` ISO 8601).
Limits: title 1-120 characters, text up to 4000.

## Files

- `apps/api/src/app/notes/` - module, controllers (`notes.controller.ts`,
  `notes.pubsub.controller.ts`), service, events, types, tokens, the Mongo
  and memory repositories, `notes.service.spec.ts`.
- `apps/api/src/app/auth/permissions/user.ts` - who may call the three fields.
- `packages/shared/src/notes/note-rules.ts` (+ spec) - the shared rule.
- `apps/frontend/src/app/core/providers/notes/` - the `.graphql` documents.
- `apps/frontend/src/app/notes/` - lazy module, page, store (+ reducer spec).
- `apps/api/e2e/notes.e2e-spec.ts`, `apps/frontend/e2e/notes.spec.ts`.

## How to test

```bash
npx nx test shared && npx nx test api && npx nx test frontend
npm run e2e:api
npx nx e2e frontend -- notes.spec.ts
```

By hand: `npm start`, open http://localhost:1234/notes, sign in, add and
delete a note.

## How to debug

| Symptom | Look at |
|---|---|
| `Sign in required` | the caller is a GUEST: token / gateway (`platform-auth.md`) |
| The list stays on "Loading…" | no signed-in viewer yet: the load effect waits for `SessionService.signedIn$` |
| Notes vanish after an API restart | in-memory persistence (`PERSISTENCE=memory`) |
| `was not found among your notes` on delete | the note belongs to another account, or is already gone |

## Known limits

No editing, no paging (the whole list is returned), no index beyond `_id` -
add `{ ownerId: 1, createdAt: -1 }` before real use.
