# Platform admin panel

**Status:** built 2026-12-02 · **Feature:** `admin` · app / lambda `admin`
(`apps/admin`, a private subgraph) · frontend `/admin`.

**Who:** platform admins - the API's ADMIN role: an account whose VERIFIED
e-mail is in `PLATFORM_ADMIN_EMAIL` (comma-separated, case-insensitive, the
`environment` secret). Everyone else is refused by the permission map AND by
`AdminService` (every method checks again: `error.admin-only`); the page's
`AdminGuard` sends a guest to `/sign-in?next=%2Fadmin` and a signed-in
non-admin to `/`, and the sidebar shows the
entry only to admins (`PAGES` `access: 'admin'`).

**What:** the platform at a glance, read-only - except redelivering a
notification and sending an announcement. It never reads what a person
wrote (todo titles): counts only.

| Tab | Shows | API |
|---|---|---|
| Overview | people, active in the last 7 days, open / done todos, notifications of 7 days, pending / failed in the outbox, push devices | `adminOverview` |
| People | every recorded account (`users`): e-mail, name, first / last seen, todo count, push devices; search by e-mail, name or id | `adminUsers(search)` |
| Notifications | the outbox: the latest 200 of `notification_events`, filter by status; "Deliver again" for FAILED / PENDING | `adminNotificationEvents(status)`, `adminRedeliverNotification(id)` |
| Activity | the audit trail of everyone (default 100, max 500) | `adminActivity(limit)` |
| Announce | a message to everyone or to one account, through the `announcement` form (`<dynamic-form>`; the user list is the form's `optionsFrom: 'users'`) | `adminAnnounce(input)` -> recipients |

An announcement is a notification of type `ANNOUNCEMENT` (bell, push,
e-mail when the person allows it), recorded as `ANNOUNCEMENT_SENT`. The API
checks it with `validateForm(ANNOUNCEMENT_FORM, input, lang, { users })` - a
`userId` that is not a recorded account is refused.

The service reads other apps' collections directly (`users`, `todos`,
`notification_events`, `push_subscriptions`, `activity`) - apps never import
each other. A new app that the admin should count: read its collection
there.

## Files

| Path | What |
|---|---|
| `apps/admin/src/admin/` | module, controller, service, types |
| `packages/server/src/auth/permissions/admin.ts` | the ADMIN-only entries |
| `packages/server/src/auth/auth.config.ts` | `PLATFORM_ADMIN_EMAIL`, `isPlatformAdmin` |
| `packages/shared/src/forms/index.ts` | `ANNOUNCEMENT_FORM` (+ texts) |
| `apps/frontend/src/app/admin/` | page + store |
| `apps/frontend/src/app/core/providers/admin/` | the documents |
| `apps/frontend/src/app/core/navigation/guards.ts` | `AdminGuard` |
| `apps/frontend/src/app/core/i18n/dict/admin.ts` | the page's texts |

## How to test

```bash
npm run e2e:api                            # admin.e2e-spec: sees everything, announces (form-checked),
                                           # refuses a USER; auth.e2e-spec: ADMIN only from a verified e-mail
npx nx test @starter/server -- permissions # admin fields are ADMIN only
npx nx e2e frontend -- admin.spec.ts shell.spec.ts
npm run e2e:live                           # e2e-live/admin.spec.ts: a real admin announces; anyone else is turned away
```

## How to debug

- "Only a platform admin can do this." for you -> your e-mail is not in
  `PLATFORM_ADMIN_EMAIL` of the lambda that answered (`admin`), or the
  account's e-mail is not verified. Changing the secret restarts the lambdas
  that mount it.
- A person is missing from People -> they have not called `me` since the
  `users` record exists (`account.md`).
- "Deliver again" does nothing -> the event is already DONE; see its
  `result.error` and the `[notifier]` log.
