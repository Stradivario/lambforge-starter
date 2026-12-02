## 2026-12-02 - admin: The platform admin panel without tenants, with announcements

**Feature:** admin · **Type:** feat

- ADMIN only (a verified e-mail in PLATFORM_ADMIN_EMAIL): an overview of
  counts, the people, the notification outbox with redelivery, and
  everyone's activity. It shows counts, never what a person wrote.
- `adminAnnounce` sends a message to everyone or to one person through the
  backend-defined `announcement` form. That form exercises `visibleWhen`
  and `optionsFrom: 'users'`. The sender is never told.
- **Test:** `apps/api/e2e/admin.e2e-spec.ts`, `apps/frontend/e2e/admin.spec.ts`
  and `e2e-live/admin.spec.ts`.
- **Debug:** `docs/features/admin.md`.
- **Verification:** green; see the repo fragment of the same day.
