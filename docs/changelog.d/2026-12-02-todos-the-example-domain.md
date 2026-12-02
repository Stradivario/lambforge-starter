## 2026-12-02 - todos: The example domain - a person's todos, live on every device, reminded when due

**Feature:** todos · **Type:** feat

- **API** (`apps/api/src/app/todos`): CRUD scoped to the owner
  (`userId: user.id`; someone else's todo answers "not found"), checked with
  the shared `todo` form and audited. Every change goes to the person's
  devices through `todoChanged`. The daily `runDailyJobs` sends one
  TODOS_DUE reminder per person per day, then sweeps the outbox.
- **Shared:** `packages/shared/src/todos` (`isDue`, `byUrgency`) and the
  `todo` form.
- **Frontend:** `/` (`apps/frontend/src/app/todos`), with tabs, the
  `<dynamic-form>`, a two-step delete, and live updates through the
  subscription and `AppStore.live('TODOS')`.
- **MCP tools:** ListTodos, CreateTodo, UpdateTodo, SetTodoDone.
- **Test:**
  - `apps/api/e2e/todos.e2e-spec.ts`
  - `apps/frontend/e2e/todos.spec.ts`
  - `todos-reducer.spec.ts`
  - `packages/shared/src/todos/todos.spec.ts`
- **Debug:** `docs/features/todos.md`. The reminder links to `/`.
- **Verification:** all of the above is green; see the repo fragment of the
  same day.
