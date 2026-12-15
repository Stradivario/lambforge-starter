---
name: frontend-store
description: The client store pattern on @rxdi/redux-store 7 - state, ts-action creators + the feature's action union, immer reducers, TYPED effects (ofType narrows, createEffect<State>(), dispatch false) that are the store's thunks, createStore + createEpicRegistry, shallow select, app.user$ + api.watch* (live by the cache) / app.withContext, route guards instead of waiting for the token. USE BEFORE adding or changing an action, reducer, effect or selector under apps/frontend/src/app/*/store, or when "the UI does not update", "an effect never runs", "an action is handled twice", "infinite loop", or an effect does not type-check.
---

# Frontend store

Reference: `apps/frontend/src/app/todos/store/` (THE example), also
`profile/store/`, `admin/store/` and the app store `core/app/` (session,
language, theme, inbox - features read it, never copy it).

```
store/<feature>-state.ts     the state shape, initial state, pure helpers (todoProblems, toTodoInput)
store/<feature>-actions.ts   ts-action creators + `export type TodosAction = ReturnType<typeof a | typeof b ...>`
store/<feature>-reducer.ts   reducer<State>(initial, on(a, (s, { payload }) => produce(s, (d) => {...})))
store/<feature>-effects.ts   @Injectable class: everything that touches the outside world
store/<feature>-store.ts     createStore + createEpicRegistry + dispatch + select
```

**The loop:** `dispatch(action)` -> reducer (new state) -> effects (see the
action and the state BEFORE it) -> the actions they emit go round again.
Components only `select` and `dispatch` (skill `frontend-screen`).

## The store (`todos-store.ts`)

```ts
this.store = createStore<TodosState, AnyAction>({
  actionStream$: this.actions$.asObservable(),   // Subject<TodosAction>
  reducer$: of(todosReducer),
  initialState$: of(initialTodosState),
  devTools: { name: 'todos' },
  // RULE: every effect must be listed here or it never runs.
  epic$: createEpicRegistry(this.effects.todos$, this.effects.saveTodo$, ...),
  destroy$: this.destroy$,
});
dispatch(action: TodosAction) { this.actions$.next(action); }   // the feature's own union
select<T>(project: (s: TodosState) => T) {
  return this.state$.pipe(map(project), distinctUntilChanged(shallowEqual));
}
```

A singleton (`@Injectable`): it outlives the page the router re-creates, so
the `enter...` reducer case resets what must not survive navigation.

## Typed effects (v7: the library types them)

All from `@rxdi/redux-store`: `AnyAction`, `ofType`, `createEffect`.
- `ofType(a, b)` narrows to EXACTLY those creators' actions (`ActionOf<a|b>`):
  the payload after it is typed. No type argument, never a hand-written
  `filter(({ type }) => ...)`. Different payloads -> a union: `merge` two
  `ofType` streams (`admin-effects.ts` `load$`).
- `createEffect<TodosState>()((action$, state$) => ...)` types `state$`;
  `createEffect()` without state. It emits actions of any store; annotate an
  inner branch `: Observable<AnyAction>` when it returns different creators.
- `createEffect({ dispatch: false })` may emit anything and it is dropped -
  for `tap` side effects (`app-effects.ts` `lang$`, `theme$`, `signOut$`).
- Never `any`; never `state$: State$` on the parameter (fails under `strict`).

## Effects are the thunks - the patterns (all in the repo)

```ts
// load on enter, kept open: a live `changed` (another device) or a catch-up
// makes the cache read it again and this emits again (todos$). No wait for
// the token here: the route's SignedInGuard opened the page once it was ready.
action$.pipe(ofType(enterTodos), switchMap(() => this.app.user$),
  switchMap(() => this.api.watchAll('todos', [
      { query: 'todos.query.graphql', variables: {} },
      { query: 'form.query.graphql', variables: { name: 'todo' } }]).pipe(
    map(({ todos, form }) => todosLoaded({ todos: todos ?? [], form: form ?? null })),
    catchError((e) => of(failed({ message: messageOf(e) }))))));   // INSIDE the inner pipe

// save: the shared form rules first, then ONE write; a second click while busy is ignored (saveTodo$)
action$.pipe(ofType(saveTodo), withLatestFrom(state$, this.app.lang$),
  exhaustMap(([, s, lang]): Observable<AnyAction> => {
    const problems = todoProblems(s.form, s.draft, lang);   // = the API's validateForm
    if (Object.keys(problems).length || !s.form) return of(problemsFound(problems));
    return this.api.write('create-todo.mutation.graphql', { input: toTodoInput(...) }).pipe(
      map(({ createTodo }) => todoSaved(createTodo)), catchError(...));
  }));

// parallel, one request per item (toggleDone$): mergeMap; the failure names the item
mergeMap(({ payload: todo }) => this.api.write('set-todo-done.mutation.graphql',
  { id: todo.id, done: !todo.done }).pipe(
  map(({ setTodoDone }) => todoChanged({ todo: setTodoDone, deleted: false })),
  catchError((e) => of(failed({ message: messageOf(e), id: todo.id })))))

// two-step confirm from the state BEFORE the action (deleteTodo$)
withLatestFrom(state$), mergeMap(([{ payload: id }, s]) =>
  s.armed !== id
    ? timer(ARMED_MS).pipe(map(() => disarm()))       // first click: the reducer armed it
    : this.api.write('delete-todo.mutation.graphql', { id }).pipe(...))

// no listener of its own: a change elsewhere comes through the cache
// (`changed` -> api.forget -> the watch above emits). A new EVENT (not data)
// is listened to once, in AppEffects (skill `subscriptions`).
```

- **Several actions from one effect:** emit them in order from one stream -
  `profile-effects.ts` `load$` sends `settingsLoaded(...)` and then the
  `deviceChecked(...)` of this browser - every time its `watch` emits.
- **Flattening on purpose:** `switchMap` latest only (loads, search),
  `exhaustMap` ignore while busy (save, send), `concatMap` in order
  (`profile` `toggle$`: a fast second click must not overtake), `mergeMap`
  parallel (per item).
- Name an effect after the document it sends; one action + one effect per
  API operation. No generic `run(op)` switch, no `getState()`.

## Reducers and selectors

- Pure: no requests, timers, `Date`, DOM ("today" is read in the component).
- Apply this device's own answers idempotently (`todoChanged` upserts /
  removes by id): the `watch` of the list emits the same thing again after
  the live `changed` event.
- An action that changes nothing returns the SAME object (`setTab`,
  `disarm`): no emission, no re-render.
- `select(project)` is shallow: build the model from state fields, never new
  arrays / objects computed inside it (compute in `Render`).
- A rule the reducer, the effect and the component need is ONE pure function
  in `-state.ts` or `@starter/shared` (`todoProblems` -> `validateForm`).

## The app store (`@core/app`)

- `app.user$` - the signed-in `UserContext` (`userId`, `name`, `email`,
  `emailVerified`, `isAdmin`); emits again only when the person changes.
- Load a page on its `enterX` with `app.user$` + `api.watch*` (live by the
  cache: skill `subscriptions`). `api.watch*` never completes - combine
  with `combineLatest`, never `forkJoin`. `read*` is one-shot, for what does
  not change under the page (a form definition).
- Effects never wait for the token themselves: a page that needs a person
  has a guard on its route (`SignedInGuard`, `AdminGuard` in
  `core/navigation/guards.ts`), which opens it only once the app knows who
  is here. An effect asking on `enterX` of an unguarded page asks as a
  GUEST on a direct visit / reload ("Sign in required").
- `app.lang$`; `app.withContext(model$)` in `State` adds `lang` + `context`.

## Pitfalls

- An effect not in `createEpicRegistry(...)` never runs - no error.
- `catchError` outside the inner pipe: the first error ends the effect for good.
- The effect sees the state BEFORE its action: read what the action carries
  from its payload (`admin` `openTab`), use the old state on purpose (confirm).
- Feed actions only through `dispatch`; wiring them into a second stream
  runs the reducer twice.
- `debounceTime` never fires under Playwright's `page.clock.setFixedTime`
  (it compares `Date.now`): use `auditTime` / `throttleTime`.

## Verify / debug

Redux DevTools (`devTools: { name }`) shows every action and state. A reducer
spec next to it (`core/app/app-reducer.spec.ts` is the model), the operation
in the e2e mock (skill `e2e-tests`), `npm run verify` + `npm run e2e:frontend`.
