## 2026-12-15 - subscriptions: Live changes by id: changed { kind, action, ids } through LiveChanges, the browser forgets them in its Apollo cache and the pages (watch) read again; todoChanged and app.live are gone

**Feature:** subscriptions · **Type:** feat

- A change is told by id, never as data: `packages/server/src/changes`
  (`LiveChanges.tell(people, { kind, action: CREATED | UPDATED | DELETED, ids })`,
  `Change`, `changesChannel`, `ChangesModule`, a new layer between `auth`
  and `audit`) publishes per person; `apps/subscriptions`
  `changes.subscription.ts` serves `changed` on the socket's verified user
  only. `packages/server/src/live/` and `todoChanged` / `TodoChange` are gone.
- Who tells: `TodosService` (`Todo`), `AuditLog.record` (`Activity`, every
  audited change), `NotificationsService` mark read / all read
  (`Notification`), `NotificationSettingsService` preferences and devices
  (`NotificationSettings`; `ChangesModule` in `apps/notifications`).
- Browser: `AppEffects` listens to `changed.subscription.graphql` and calls
  `api.forget(change)` (`core/providers/api/live-cache.ts`: fields of
  `Kind:id` cleared, a deleted one evicted, `LIVE_FIELDS[kind]` evicted from
  `ROOT_QUERY`, `gc`); pages read with `api.watch / watchAll / watchEach`
  (Apollo `watchQuery`, Apollo's defaults - no `fetchPolicy`), the catch-up
  is `api.refreshOpen()`. `AppStore.live()`, the todos `todoChanged$`
  effect and the profile's `disabled$` re-read are gone. Fixes a bell count
  that jumped back after "mark read" (the `watch` re-emitted its stale list).
- E2E mock: `state.changed(kind, action, ids)`; the todos and notifications
  mocks call it from their mutations.
- Shared with lambforge-starter-simple (`starter-sync.json`): the generic half belongs there too - `npm run sync:check` lists the drift.
- **Test:** `npx nx test frontend` (`live-cache.spec`); `npm run e2e:api`
  (`subscriptions.e2e-spec`: Todo CREATED / UPDATED + Activity CREATED reach
  ada only); `npx nx e2e frontend -- todos.spec.ts profile.spec.ts
  notifications.spec.ts` (another device, the live activity, the bell).
- **Debug:** `[changes] not published` in an app log; a `changed` frame in
  the browser's WS tab; a list that misses a new item = its field missing
  from `LIVE_FIELDS`; a page that never loads = a `watch*` inside `forkJoin`.
- **Verification:** lint, typecheck, `npm test`, `npm run e2e:api` (with
  `E2E_NATS_URI` + `E2E_MONGO_URI`: 28/28), `npm run e2e:frontend`,
  `npm run e2e:live` - all green.
