# Todos (the example domain)

**Status:** built 2026-12-02 · **Feature:** `todos` · domain `todos` (lambda
`api`; its subscription on lambda `subscriptions`) · frontend `/`.

A signed-in person keeps their own todos: a title, notes, a priority, a due
date, "remind me". They see the open ones first (nearest due date, then
priority), tick them off, edit and delete them, and every change shows up on
their other devices without a reload. Once a day the scheduler reminds them
of what is due (bell, push, e-mail - as their settings say).

It exists to show every pattern of the starter in one small domain. Copy its
shape for your first real domain, then delete it ("How to replace it" below).

## How it works

```
/ (todos page) -> TodosStore effects -> ApiProvider (typed .graphql documents)
  -> gateway (verifies the token) -> api: TodosController -> TodosService
       1. validateForm(TODO_FORM, ...)   the same rules the page ran
       2. Stores.collection('todos')     every query carries userId: user.id
       3. AuditLog.after(...)            TODO_CREATED / UPDATED / DONE / REOPENED / DELETED
       4. publish todos.<userId>         -> NATS -> subscriptions lambda -> todoChanged
```

- **Ownership.** `TodosService.own()` reads `{ id, userId: user.id }`;
  another person's todo answers "The todo was not found" (`thing.todo`), never
  "forbidden".
- **One form, two checks.** `TODO_FORM` (`packages/shared/src/forms`) is
  served by `form(name: "todo")`, rendered by `<dynamic-form>` and checked by
  the store's `saveTodo$` effect (no request for a wrong draft) AND by the
  service (the API never trusts the client). `updateTodo` checks the whole
  todo as it would be after the change.
- **Shared rules.** `packages/shared/src/todos`: `TODO_PRIORITIES`,
  `isDue`, `isOverdue`, `byUrgency` (the list's order), `daysUntil`. The API
  sorts with `byUrgency` and computes `overdue` when it sends a todo
  (`sentTodo`); the page uses the same functions for its tabs and deadlines.
- **Live.** Every change is published on `todos.<userId>` (`todosChannel`,
  `todos.records.ts`) as `{ todo, deleted }`. `TodosPubSubController`
  subscribes a socket only to its own VERIFIED user's channel. The page's
  `todoChanged$` effect listens; the reducer applies a change idempotently
  (the tab's own change comes back too). The list also reloads on a TODOS
  notification or after the socket was away (`AppStore.live('TODOS')`).
- **Daily reminder.** `runDailyJobs` (SYSTEM only - the scheduler) =
  `TodoJobs.runDaily()`: open todos with `remind: true` that are due within
  `REMINDER_DAYS` (or overdue), grouped per person, ONE `TODOS_DUE`
  notification each (`email: true`), then `remindedOn = today` so a second run
  the same day does nothing; then the outbox sweep. Answers
  `JobReport { date, reminders, redelivered }`.
- **Delete** is two clicks on the page (the effect sees the state BEFORE its
  action: armed for this id = the second click); an armed button disarms
  after 4 s (`ARMED_MS`).

## API

| Field | Type | Role |
|---|---|---|
| `todos(openOnly: Boolean)` | `[Todo!]!` | USER |
| `todo(id: String!)` | `Todo!` | USER |
| `createTodo(input: TodoInput!)` | `Todo!` | USER |
| `updateTodo(id: String!, input: TodoUpdateInput!)` | `Todo!` | USER (only the fields that change) |
| `setTodoDone(id: String!, done: Boolean!)` | `Todo!` | USER |
| `deleteTodo(id: String!)` | `Boolean!` | USER |
| `todoChanged` (subscription) | `TodoChange! { todo, deleted }` | USER |
| `runDailyJobs` | `JobReport!` | SYSTEM |

`Todo { id title notes priority dueDate remind done doneAt overdue createdAt
updatedAt }`. Limits (the form): title required, up to 200 characters; notes
up to 4000; priority `LOW | NORMAL | HIGH` (default `NORMAL`); `dueDate`
`YYYY-MM-DD`.

## Files

| Path | Responsibility |
|---|---|
| `apps/api/src/app/todos/todos.types.ts` | `Todo`, `TodoChange`, `TodoInput`, `TodoUpdateInput`, `JobReport` |
| `apps/api/src/app/todos/todos.controller.ts` | the resolvers (thin) + `runDailyJobs` |
| `apps/api/src/app/todos/todos.service.ts` | form check, owner scope, audit, publish |
| `apps/api/src/app/todos/todos.pubsub.controller.ts` | `todoChanged`: the channel from the verified user |
| `apps/api/src/app/todos/todos.records.ts` | `TodoRecord` (generated type + `userId`, `remindedOn`), `todosChannel` |
| `apps/api/src/app/todos/todos.jobs.ts` | the daily reminder |
| `apps/api/src/app/auth/permissions/{user,system}.ts`, `audit.ts` | who may call it; what each mutation records |
| `packages/shared/src/todos/` (+ `todos.spec.ts`) | the pure rules |
| `packages/shared/src/forms/index.ts` (`TODO_FORM`), `texts.ts` | the form and its texts (en + bg) |
| `packages/shared/src/activity/index.ts` | the `TODO_*` audit codes |
| `packages/shared/src/i18n/{messages,notifications}.ts` | `thing.todo`, `notification.TODOS_DUE.*`, the type `TODOS_DUE` |
| `packages/shared/src/notify/index.ts` | category `TODOS` |
| `apps/frontend/src/app/core/providers/todos/` | the `.graphql` documents |
| `apps/frontend/src/app/todos/` | lazy module, page, store (actions, reducer, effects, state) |
| `apps/frontend/src/app/core/i18n/dict/todos.ts` | the page's texts |
| `apps/frontend/src/app/core/navigation/pages.ts` | `PATHS.todos = '/'`, the sidebar entry |
| `apps/mcp/lambforge.yaml` | tools `ListTodos`, `CreateTodo`, `UpdateTodo`, `SetTodoDone` |
| `apps/scheduler/` | calls `runDailyJobs` once a day |

## Config

`REMINDER_DAYS` (default `1`): an open todo due within this many days, or
overdue, is reminded. `FIXED_TODAY` (`YYYY-MM-DD`, e2e only) freezes "today".

## How to test

```bash
npx nx test shared                 # todos.spec (rules), forms.spec (the todo form)
npx nx test api                    # audit.spec, permissions.spec
npm run e2e:api                    # todos.e2e-spec: CRUD through the form, ownership, the daily job;
                                   # subscriptions.e2e-spec: a change reaches the other devices only
npx nx e2e frontend -- todos.spec.ts
```

By hand: `npm start`, open http://localhost:1234, sign in, add a todo, open
the same page in a second window and tick it off in the first.

## How to debug

| Symptom | Look at |
|---|---|
| `Sign in required` | the caller is a GUEST: token / gateway (`platform-auth.md`) |
| `The todo was not found` | the todo belongs to another account, or is already deleted |
| A change does not reach the other window | `[todos] change not published` in the API log; the socket (`subscriptions.md`) |
| No reminder | `remind` off, no `dueDate`, not due within `REMINDER_DAYS`, already reminded today (`remindedOn`), or the scheduler did not run (`[scheduler]` log) |
| The page accepts what the API refuses | the page did not validate with the SERVED form (`dynamic-forms.md`) |

## How to replace it

The domain touches these places; keep the shape, change the names:

1. **API**: `apps/api/src/app/todos/` -> `app/<domain>/`; `DOMAINS` in
   `app.constants.ts`; `API_DOMAINS` in `src/modes/api.ts` (and
   `modes/subscriptions.ts` if it has a subscription); the import in
   `app.module.ts`; the alias in `aliases.cjs` + `tsconfig.json` `paths`;
   the folder in `domains` of `apps/api/eslint.config.mjs`; its collection in
   `COLLECTIONS` (`database.tokens.ts`).
2. **Access**: the fields in `auth/permissions/user.ts`, every mutation in
   `auth/permissions/audit.ts` (`audit.spec.ts` fails otherwise), the codes in
   `packages/shared/src/activity`.
3. **Daily job**: `runDailyJobs` lives in `todos.controller.ts` /
   `todos.jobs.ts` - move it to your domain (or keep a slim `jobs` there);
   the scheduler asks for `{ date reminders redelivered }`
   (`apps/scheduler/src/main.ts`), so keep or change both sides.
4. **Notifications**: `TODOS_DUE` in `NOTIFICATION_TYPES`, `TODOS` in
   `NOTIFICATION_CATEGORIES` / `CATEGORY_OF`, its texts in `messages.ts`.
5. **Shared**: `packages/shared/src/todos`, `TODO_FORM` in `FORMS` (+ texts).
6. **Admin**: `admin.service.ts` reads the `todos` collection for its counts
   (`todosOpen`, `todosDone`, a person's `todos`) - point them at your data.
7. **Frontend**: `app/todos/`, `PATHS` / `PAGES`, the route in
   `app.module.ts`, the folder in `features` of `apps/frontend/eslint.config.mjs`,
   `core/providers/todos/`, `core/i18n/dict/todos.ts` (and its entry in
   `core/i18n/i18n.ts`), the manifest shortcut (`src/manifest.webmanifest`).
8. **Assistant**: the todo operations in `apps/mcp/lambforge.yaml`.
9. **Tests**: `apps/api/e2e/todos.e2e-spec.ts` (+ `support/scenario.ts`),
   `apps/frontend/e2e/todos.spec.ts`, `e2e/support/mocks/todos.ts`.
10. `npm run introspect`, `npm run build:shared`, `npm run verify`,
    `npm run e2e:frontend`. Steps in detail: skill `add-feature`.
