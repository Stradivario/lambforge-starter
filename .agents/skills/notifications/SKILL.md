---
name: notifications
description: Telling people what happened - a new notification type (NOTIFICATION_TYPES, CATEGORY_OF, texts in both languages, `notifier.send` with exceptUserId, e-mail only for things to act on, an e2e case), and the whole pipeline - outbox, dispatcher, bell + live event, e-mail (Resend), web push (VAPID), per-category preferences, the live socket with fresh token + reconnect + catch-up, `AppStore.live` for lists. USE BEFORE adding or changing a notification, a category, an e-mail, push, notification preferences, or when a notification, e-mail or push does not arrive, arrives twice, or arrives late.
---

# Notifications

Doc: `docs/features/notifications.md` (+ `pwa.md` for push on the device).
Code: `apps/api/src/app/notifier/` (the layer every domain sends through),
`apps/api/src/app/notifications/` (inbox + settings domain),
`packages/shared/src/notify/` + `i18n/notifications.ts`,
`apps/frontend/src/app/core/app/` (bell, live), `core/pwa/`,
`src/service-worker.ts`. References: `TODOS_DUE` (`todos/todos.jobs.ts`),
`ANNOUNCEMENT` (`admin/admin.service.ts`), `TEST` (`notification-settings.service.ts`).

## Add a notification for an action

1. **Type**: a value in `NOTIFICATION_TYPES` (`packages/shared/src/i18n/notifications.ts`)
   with a comment saying when it is sent.
2. **Category**: its entry in `CATEGORY_OF` (`packages/shared/src/notify/index.ts`).
   A new category goes into `NOTIFICATION_CATEGORIES` (the GraphQL enum
   `NotificationCategory` is built from it - introspect) and gets
   `profile.category.<CAT>` in BOTH languages of
   `apps/frontend/src/app/core/i18n/dict/profile.ts` (the switches on /profile).
3. **Texts**: `notification.<TYPE>.title` and `.body` in BOTH `en` and `bg`
   of `packages/shared/src/i18n/messages.ts`. Facts only, no sentence
   stored: params `{actor}`, `{subject}`, `{count}`, `{body}` (= `detail`),
   `{amountText}`, `{dueText}`.
4. **Send** in the service, AFTER the change is saved:

   ```ts
   switchMap((saved) => this.notifier.send({
     to: [{ userId: responsible.id, email: responsible.email, name: responsible.name }],
     exceptUserId: user.id,            // never tell people about their own action
     language: responsible.language,   // the e-mail / push language; the bell renders each reader's
     facts: { type: 'X_ASSIGNED', actor: user.name ?? user.email, subject: saved.title },
     link: '/',                        // a path the frontend routes (PATHS)
     email: true,                      // ONLY for something to act on
   }).pipe(map(() => saved))),
   ```
   `send` never fails the change (it logs `[notifier] event not queued`).
   Read the recipient through `Stores` (`users` has `email`, `name`,
   `language`); domains never import each other.
5. `npm run build:shared`; a page that lists the thing loads with
   `this.app.live('<CAT>')`.
6. **API e2e** on the `local` entry: the action by A puts one unread
   notification in B's `notifications` (type, subject, link) and none in A's.

## The pipeline

```
service -> Notifier.send -> notification_events row (PENDING)   the outbox
        -> delivers here?  yes: dispatcher.handle(id)
                           no:  nudge {id} on NOTIFICATION_EVENTS_SUBJECT (NATS)
dispatcher: claim (PENDING -> SENDING, once) -> per recipient + preferences:
   bell  inbox row + live event on notifications.<userId>   (always)
   mail  event.email && an address && the category allows EMAIL
   push  the category allows PUSH -> every device (a 'gone' one is removed)
-> DONE + result { inbox, email, push } | FAILED (retried up to 3 attempts)
```

- **Who delivers**: a process that serves `notifications` and is not
  `SUBSCRIPTIONS_ONLY` - the `api` lambda, locally the one process.
  `dispatcher.start()` (from `NotificationsController`) listens on the
  subject and sweeps. With NATS and no such process, events wait for the
  sweep. `PUBSUB=memory`: the sending process delivers.
- **Sweep**: at start and in `runDailyJobs` - PENDING older than 30 s and FAILED.
- **E-mail**: `ResendMailer` with `RESEND_API_KEY` + `MAIL_FROM` (a
  verified domain), else `LogMailer`. Footer `mail.footer` -> `APP_URL + link`.
- **Push**: `WEB_PUSH_VAPID_PUBLIC_KEY` / `_PRIVATE_KEY` / `WEB_PUSH_SUBJECT`
  (generate ONCE: `npx web-push generate-vapid-keys`; changing them drops
  every device). The browser subscribes with `pushPublicKey` of
  `notificationSettings` (`core/pwa/push.ts`) -> `savePushSubscription`;
  the service worker shows the `PushPayload` and opens its `link`.
- **Preferences**: `notification_preferences` (id = user id), per category
  `email` / `push`; missing = on; `SYSTEM` (the test) always goes out.

## Live in the browser

- `AppEffects.notificationReceived$` (`core/app/app-effects.ts`): after
  `meLoaded`, `resetSocket()` and listen to `notificationReceived`; retry
  with backoff, `repeat` when the stream ends; after a loss re-read the
  inbox. Catch-up on `reconnected()`, tab visible, `online`.
- The socket's `connectionParams` read a FRESH token on every connect
  (`core/core.module.ts`) - an old one is refused after an idle hour.
- `AppStore.live(...categories)` re-emits `user$` on a live notification of
  those categories or after a catch-up (`auditTime(300)`, never
  `debounceTime` - it does not fire under Playwright's fixed clock).

## Debug

| Symptom | Look at |
|---|---|
| Nothing in the bell | `adminNotificationEvents` (/admin, outbox): no row = `send` never ran / `[notifier] event not queued`; PENDING = nobody delivers (no process serves `notifications`, NATS split) - `adminRedeliverNotification` |
| FAILED | the row's `result.error`, log `[notifier] event <id> failed` |
| Bell fills only after a refresh | the socket: log `[auth] rejected token` in `subscriptions`, a stale token in `connectionParams`, `api` and `subscriptions` on different NATS |
| No e-mail | `[mail] (not sent, no RESEND_API_KEY)`, `email: true` missing, the person switched the category off, `[notifier] mail to ... failed` |
| No push | `[push] (off, no VAPID keys)`, device `lastError` on /profile, the category switched off, keys changed |
| Wrong language | `language` of the notice (e-mail / push); the bell uses the reader's |
| Delivered twice | two dispatchers without the claim - never bypass `handle(id)` |
| A link opens "not found" | `link` is not a route in `PATHS` |
