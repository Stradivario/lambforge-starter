# Account (who is calling, the users record, the audit trail)

**Status:** built 2026-12-02 · **Feature:** `account` · app / lambda
`account` (`apps/account`, a private subgraph; it also serves the forms) +
the `audit` layer (`packages/server`).

The API's answer to "who is this?" and "what did they change?". Signing in
records the account in `users` (first / last seen, the language), so the
admin panel can list people and the notifier can e-mail them in their
language. Every change a person makes leaves a line in their audit trail,
which they see on `/profile`.

## How it works

- **`me`** - the page's first question after Firebase restored the session
  (`SessionService.me$` in `core/session`, `me.query.graphql`; the app store
  follows it). A GUEST gets
  `{ viewer: { id: "guest", role: "GUEST" }, firstSeenAt: null }`. A USER or
  ADMIN is upserted into `users` (`insertIfAbsent`, else `update` of
  email / name / picture / language / `lastSeenAt`). A failed write is logged
  (`[account] not recorded`), never a failed sign-in.
- **`viewer`** - the quick check (`Viewer { id role email emailVerified name
  picture }`), the same answer without `firstSeenAt`; also what the gateway's
  smoke test asks.
- **The users record** (`UserRecord` in `account.service.ts`): `id` (Firebase
  uid), `email`, `name`, `picture`, `language`, `firstSeenAt`, `lastSeenAt`.
  The source of truth for identity stays Firebase - this is a record of use.
  Other apps read it by collection, never by import (the daily job,
  `admin.service.ts`).
- **The audit trail** (`packages/server/src/audit`, a layer every app
  stands on):
  `AuditLog.record(user, { action, subject?, detail? })`, or in a pipe after
  the save `this.audit.after(user, entry | (saved) => entry)`. A row in
  `activity`: `id, userId, at, actor (name / e-mail / id), action, subject,
  detail`. Append-only; a failed write is logged (`[audit] not recorded`),
  never a failed change. `AuditLog.mine(user, limit)` = the caller's own,
  newest first (1..500).
- **`activity(limit)`** - the caller's own trail (default 50), without
  `userId`. The admin panel reads everyone's (`adminActivity`).
- **The audit map** (`packages/server/src/auth/permissions/audit.ts`
  `MUTATION_AUDIT`): every
  mutation lists the `ACTIVITY_ACTIONS` it records, or `{ none: 'why' }`.
  `audit.spec.ts` fails when a mutation of USER / ADMIN / SYSTEM is missing
  from it, when it names an unknown code, or when a code is never used - a
  new mutation can not ship without deciding.

| Mutation | Records |
|---|---|
| `createTodo` / `updateTodo` / `deleteTodo` | `TODO_CREATED` / `TODO_UPDATED` / `TODO_DELETED` |
| `setTodoDone` | `TODO_DONE` or `TODO_REOPENED` |
| `adminAnnounce` | `ANNOUNCEMENT_SENT` |
| the inbox and notification settings, `adminRedeliverNotification` | none (reason in the map) |

## Files

| Path | Responsibility |
|---|---|
| `apps/account/src/account/` | module, controller (`me`, `viewer`, `activity`), service (`UserRecord`), types |
| `packages/server/src/audit/audit-log.ts` | `AuditLog`, `ActivityRecord` |
| `packages/server/src/auth/permissions/audit.ts` (+ `audit.spec.ts`) | the audit map |
| `packages/shared/src/activity/index.ts` | `ACTIVITY_ACTIONS` - the codes |
| `apps/frontend/src/app/core/providers/account/queries/` | `me`, `activity`, `form` documents |
| `apps/frontend/src/app/core/session/`, `core/app/` | `me` -> the session; the app store's `user$` |
| `apps/frontend/src/app/profile/` | "My activity" on `/profile` (`activity$` effect) |
| `apps/frontend/src/app/core/i18n/dict/todos.ts` | the labels of the codes (`activity.<CODE>`) |

## A new audited change

1. Its code in `ACTIVITY_ACTIONS` (`packages/shared/src/activity`) and its
   label in both languages in the frontend dictionary.
2. `this.audit.after(user, { action, subject })` in the service, after the
   save.
3. The mutation in `MUTATION_AUDIT` (`auth/permissions/audit.ts`).
4. `npx nx test @starter/server -- audit` passes.

Never put a secret or a whole record into `detail` - names of changed
fields at most (see `updateTodo`).

## How to test

```bash
npx nx test @starter/server -- audit permissions   # the audit map, who may call me / activity
npm run e2e:api                          # auth.e2e-spec (viewer, roles), admin.e2e-spec (users, the trail)
npx nx e2e frontend -- profile.spec.ts   # the activity list
```

## How to debug

| Symptom | Look at |
|---|---|
| A person is missing from the admin panel | they never called `me` after this deploy (it writes the record); `[account] not recorded` in the log |
| A change is not in the trail | the service does not call `audit.after`; `[audit] not recorded` |
| `audit.spec` fails | a new mutation missing from `MUTATION_AUDIT`, or a code added but unused |
| E-mails in the wrong language | `users.language` = the language of the last `me` call (`x-lang`) |

## Known limits

Indexes are created at start (`INDEXES` in `database/mongo-stores.ts`:
`users.email`, `activity.userId+at`, `activity.at`). No account deletion /
export yet.
