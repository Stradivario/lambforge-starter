## 2026-12-02 - notifications: The pipeline made generic - recipients, language, TODOS_DUE / ANNOUNCEMENT / TEST

**Feature:** notifications · **Type:** feat

- `Notifier.send({ to, language, facts, link, email, exceptUserId })` takes
  plain recipients: no tenant.
- The facts are actor, subject, detail, amount, dueDate and count. The
  categories are TODOS, ANNOUNCEMENTS and SYSTEM.
- The process that serves the `notifications` domain (and is not the
  WebSocket lambda) delivers; with NATS it also listens for nudges.
- The browser socket asks for a fresh token on every connect, and lists
  reload through `AppStore.live`.
- **Test:**
  - `notifier.service.spec.ts`
  - the API e2e `subscriptions` and `admin` suites
  - `notification-pipeline` (needs NATS and MongoDB)
  - the browser `notifications`, `profile` and `shell` suites
- **Debug:** `docs/features/notifications.md` and the skill
  `notifications`.
- **Verification:** green; see the repo fragment of the same day.
