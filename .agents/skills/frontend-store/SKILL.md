---
name: frontend-store
description: The client store pattern (@rxdi/redux-store) - ts-action creators, immer reducers, effects with dispatch true vs false, the epic registry, shallow selectors, one store per feature. USE BEFORE adding or changing an action, reducer, effect or selector under apps/frontend/src/app/*/store, or when "the UI does not update", "an effect never runs", "an action is handled twice", "infinite loop".
---

# Frontend store

Reference: `apps/frontend/src/app/notes/store/`. Handbook:
`docs/handbook/03-frontend.md`.

```
store/<feature>-state.ts     the state shape + initial state
store/<feature>-actions.ts   ts-action creators + the action union
store/<feature>-reducer.ts   pure: on(action, (s, a) => produce(s, d => {...}))
store/<feature>-effects.ts   everything that touches the outside world
store/<feature>-store.ts     createStore + the epic registry + select / dispatch
```

## The loop

action (`dispatch`) -> reducer (new state) -> effects (see the action and
the state BEFORE it) -> more actions. Components `select` and `dispatch`.

## Adding an operation

1. Actions: the request and its results, named for what happened
   (`createNote`, `noteCreated`, `failed`).
2. Reducer cases with `produce`. Pure: no requests, timers, DOM.
3. One effect named after the document it sends:

   ```ts
   createNote$ = createEffect()((action$, state$: State$) =>
     action$.pipe(
       ofType(createNote),
       withLatestFrom(state$),
       exhaustMap(([, s]) =>
         this.api.write('create-note.mutation.graphql', { input: s.draft }).pipe(
           map(({ createNote }) => noteCreated(createNote)),
           catchError((e) => of(failed(messageOf(e)))),
         ),
       ),
     ),
   );
   ```
4. **List it in `createEpicRegistry(...)` in the store** - an unregistered
   effect never runs.
5. A reducer spec (`*-reducer.spec.ts`) and the operation in the e2e mock.

## Rules

- `createEffect()` dispatches what it emits; `createEffect({ dispatch: false })`
  is a `tap` side effect (router, storage, sound).
- Catch errors INSIDE the inner pipe (`catchError` -> a failure action), or
  one error ends the effect for good.
- Flattening on purpose: `switchMap` latest only (loads, search), `exhaustMap`
  ignore while busy (save, pay), `concatMap` in order, `mergeMap` parallel.
- Actions enter only through `store.dispatch` (`actions$.next`). Do not also
  feed them into another stream wired as `actionStream$`: the reducer would
  run twice.
- A rule both the reducer and an effect need (is this draft valid?) is one
  shared function both call - they cannot drift apart
  (`validateNote` from `@starter/shared`).
- An action that changes nothing returns the SAME state object: no emission,
  no re-render. Do not wait for a state change after an action that may be
  refused.
- `select((s) => model)` emits only when a field of the model changed
  (shallow): build the model from state fields, never new arrays / objects
  computed inside the selector.
- No generic `run(operation)` with a switch; no synchronous `getState()`.
- The store is a singleton: it outlives the page the router re-creates.
  Reset what must not survive navigation in the `enter...` action.
- Effects that need the user wait for `SessionService.signedIn$`.
- Live events (`this.api.listen(...)`): one effect, restarted on every
  change of viewer after `this.api.resetSocket()`; the reducer applies an
  event idempotently - the tab's own change also comes back as an event.

## Debug

Redux DevTools (`devTools: { name }` in the store) shows every action and
state. An effect that never runs: not in the registry, or it errored once
without a `catchError`.
