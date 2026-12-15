# Notifications

**Status:** built 2026-12-02 · **Feature:** `notifications` · app / lambda
`notifications` (`apps/notifications`, a private subgraph and the outbox
listener; the live stream on lambda `subscriptions`) + the `notifier` layer
(`packages/server`) every app uses.

People are told what concerns them: in the bell (live), on `/notifications`,
by e-mail for things to act on, and by web push on every device they
allowed. Each person switches e-mail / push per category on `/profile`.

## The pipeline (every notification goes through it)

```
a service (any app, any lambda)
  -> Notifier.send({ to, language?, facts, link, email?, exceptUserId? })
       1. an EVENT in `notification_events` (the outbox: recipients, facts,
          link, email?, status PENDING) - nothing is lost if a pod restarts
       2. delivered at once by this process if it delivers (below), else a
          nudge { id } on the NATS subject NOTIFICATION_EVENTS_SUBJECT
          (`app.notification-events`)
  -> NotificationDispatcher.handle(id): the event is CLAIMED
     (PENDING/FAILED -> SENDING only if nobody else did), then per recipient,
     with their `notification_preferences`:
       the bell  - always: a row in `notifications` + the live event on
                   `notifications.<userId>` (the subscriptions lambda pushes
                   it to that person's sockets)
       e-mail    - when the notice asks for it, the recipient has an
                   address and the category allows (Resend; no key = logged)
       push      - every device in `push_subscriptions`, if the category
                   allows; a device the browser dropped (404/410) is removed
     -> DONE + result { inbox, email, push }  (or FAILED + error)
  -> sweep: when the dispatcher starts and in the daily job, PENDING events
     older than 30 s and FAILED ones (fewer than 3 attempts) are delivered again
```

**Who delivers.** `NOTIFICATION_DELIVERY`, set in each app's `src/mode.ts`
(never in the secret): `nudge` (the default: write the row + nudge over
NATS), `listener` (`apps/notifications`: listens on the subject, delivers,
sweeps at start), `here` (`apps/api`, the one local process: delivers at
once). Without NATS (`PUBSUB=memory`) the process that sent it delivers.
With NATS and the `notifications` lambda down, events wait in the outbox for
the sweep. The dispatcher is started by `NotificationsController`'s
constructor (controllers are built after the database is connected). An app
that sends needs `NotifierModule.forRoot` in its `AppModule`, or it exits at
start with `ServiceNotFoundError: Service 'mailer'`.

**Facts, not sentences.** A notification stores `type, actor, subject,
detail, amount, dueDate, count, link`; `notificationText(lang, facts)`
(`packages/shared/src/i18n/notifications.ts`) renders it - the inbox in the
reader's language, an e-mail and a push in the event's `language` (the
recipient's `users.language` where the sender knows it).

**The actor is never told** when the sender passes `exceptUserId: user.id`.

## Types and categories

| Type | Sent by | To | Category |
|---|---|---|---|
| `TODOS_DUE` (+ e-mail) | the daily job (`todos.jobs.ts`) | each person with due todos | `TODOS` |
| `ANNOUNCEMENT` (+ e-mail) | `adminAnnounce` (`admin.service.ts`) | everyone, or one account | `ANNOUNCEMENTS` |
| `TEST` | `sendTestNotification` | the caller | `SYSTEM` (always sent) |

Categories are the switches on `/profile` (`NOTIFICATION_CATEGORIES`,
`CATEGORY_OF`, `allows`, `withDefaults` in `packages/shared/src/notify`). A
category missing from a person's saved switches is ON.

### A new notification

1. A type in `NOTIFICATION_TYPES` (`packages/shared/src/i18n/notifications.ts`)
   and its category in `CATEGORY_OF` (a new category: `NOTIFICATION_CATEGORIES`
   + its label in `apps/frontend/src/app/core/i18n/dict/notifications.ts`).
2. `notification.<TYPE>.title` / `.body` in BOTH languages
   (`packages/shared/src/i18n/messages.ts`).
3. In the service, after the change is saved:
   `this.notifier.send({ to, facts: { type, ... }, link, email?, exceptUserId: user.id })`.
   It never fails the change (errors are logged).
4. A spec (`notifier.service.spec.ts` style) or an API e2e case.

## Live in the browser

The bell listens on the socket (`AppEffects`,
`notification-received.subscription.graphql`). A socket says who it is ONCE,
at connect; the subscriptions lambda verifies the token then. Every
connect - reconnects too - asks for a FRESH token (`connectionParams` in
`core/core.module.ts`): re-sending the token of the last HTTP request made a
socket expire after an idle hour and be refused for good ("live only after a
refresh"). A stream that errors is listened to again, and after a reconnect,
a tab back in front or a device back online what is on screen is read again
(`api.refreshOpen()`; the bell's `notifications` query is a `watch`) - what
was published while the socket was down is in the inbox, not on the socket.

Open pages follow the data through the cache, not through notifications:
they read with `api.watch*`, and the API tells "this changed, by id"
(`changed`, docs/features/subscriptions.md). Marking read tells
`Notification` UPDATED (every device of the reader reads `notifications` -
the list and its unread count - again); saving a preference or adding /
removing a device tells `NotificationSettings` UPDATED (the profile reads
the settings again).

## The person's settings (`/profile`)

- This device: Allow (the browser's permission, asked only on a click), Turn
  off, Send a test. States: on / off / blocked / unsupported (iOS outside the
  installed app) / off on the server (no VAPID key).
- E-mail / push per category; the bell always keeps everything.
- The devices that get push, with "Remove".
- A dismissible hint in the shell links here, once per browser
  (`PUSH_HINT_KEY`), while the permission is undecided.

## API

| Field | Role |
|---|---|
| `notifications(limit, unreadOnly)` -> `{ unread, items }` (default 50, max 200) | USER |
| `markNotificationRead(id)`, `markAllNotificationsRead` | USER |
| `notificationSettings` -> `{ pushPublicKey, preferences, devices }` | USER |
| `saveNotificationPreferences`, `savePushSubscription(subscription, userAgent)`, `deletePushSubscription`, `sendTestNotification` | USER |
| `notificationReceived` (subscription, channel `notifications.<userId>`) | USER |

Own data only: every query carries `userId: user.id`.

## Files

| Path | Responsibility |
|---|---|
| `packages/shared/src/notify/` | the contract: subject, categories, channels, `allows`, push payload, `deviceLabel` |
| `packages/shared/src/i18n/notifications.ts`, `messages.ts` | types, facts, texts |
| `packages/server/src/notifier/notifier.service.ts` | `Notifier` (outbox + nudge), `NotificationDispatcher` (claim, deliver, sweep) |
| `packages/server/src/notifier/notifier.tokens.ts` | records, `Mailer`, `Pusher`, `notificationsChannel` |
| `packages/server/src/notifier/{mailers,pushers}.ts` | Resend / log; web-push (VAPID) / off |
| `packages/server/src/notifier/notifier.module.ts` | `NotifierModule.forRoot({ resendApiKey, from, vapid })` |
| `packages/server/src/notifier/notification.types.ts` | the `Notification` type (served by `notifications` AND `subscriptions`) |
| `apps/notifications/src/notifications/` | the inbox, the settings API (tell `Notification` / `NotificationSettings`, `ChangesModule` in its `AppModule`); starts the dispatcher (`src/mode.ts`: `NOTIFICATION_DELIVERY=listener`) |
| `apps/subscriptions/src/subscriptions/notifications.subscription.ts` | `notificationReceived` |
| `apps/frontend/src/app/core/app/` | the bell: inbox state (a `watch`), live listening (`notificationReceived`, `changed`), the catch-up |
| `apps/frontend/src/app/core/pwa/push.ts` | permission, subscribe / unsubscribe (Observables) |
| `apps/frontend/src/app/notifications/` | the inbox page |
| `apps/frontend/src/app/profile/` | the settings page + its store |
| `apps/frontend/src/service-worker.ts` | `push` -> a notification, `notificationclick` -> the link |

## Config

`environment` secret / `apps/api/.env` (local): `RESEND_API_KEY` (empty = e-mails
are logged), `MAIL_FROM` (a sender on a domain verified in your Resend
account), `APP_URL` (links in e-mails), `APP_NAME`,
`WEB_PUSH_VAPID_PUBLIC_KEY`, `WEB_PUSH_VAPID_PRIVATE_KEY`, `WEB_PUSH_SUBJECT`.
Generate the VAPID keys ONCE (`npx web-push generate-vapid-keys`); changing
them later drops every device that allowed notifications.

## How to test

```bash
npx nx test @starter/server -- notifier   # per channel, preferences, claim-once, the sweep, dropped devices
npx nx test frontend               # app-reducer.spec (a live notification once), notifications-view.spec
npm run e2e:api                    # subscriptions.e2e-spec: a notification arrives in the right bell
E2E_NATS_URI=nats://localhost:4222 E2E_MONGO_URI=mongodb://localhost:27017 npm run e2e:api
                                   # + notification-pipeline.e2e-spec: the deployed shape
                                   #   (account, admin, notifications, subscriptions over NATS + MongoDB)
npx nx e2e frontend -- notifications.spec.ts profile.spec.ts shell.spec.ts
npm run e2e:live                   # push.spec: real API -> stand-in push service -> the real service worker
```

## How to debug

- Nothing arrives: the event in `notification_events` - `status`, `result`,
  `attempts` (also the admin panel's Notifications tab). PENDING for long = the
  `notifications` lambda is not listening (down, not `listener` in its
  `mode.ts`, another NATS; `[notifier] can not listen for events`); the
  daily job sweeps it.
- In the bell but no push: the person's `notification_preferences`, their
  `push_subscriptions` (`lastError`); `pushPublicKey` empty = no VAPID keys.
- In the inbox after a refresh, not live: the subscriptions lambda's log
  (`[auth] rejected token: "exp" claim` = a client re-sent an expired token -
  a stale frontend build?). In the browser: the WebSocket frames,
  `connection_init` -> `connection_ack`.
- Someone was not told: the actor is skipped (`exceptUserId`); an e-mail
  needs an address in `users` and `email: true` on the notice.
- Log prefixes: `[notifier]`, `[mail]`, `[push]`.

## Next

A daily digest setting, HTML e-mail templates.
