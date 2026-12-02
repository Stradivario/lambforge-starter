## 2026-12-02 - account: me, the users record and the audit trail

**Feature:** account · **Type:** feat

- `me` / `viewer` record each signed-in account in `users` (first and last
  seen, language). The admin panel lists those accounts, and the daily job
  writes to each person in their language.
- `AuditLog` (`app/audit`) records every change. `activity` returns the
  person's own trail, which the profile page shows.
- `auth/permissions/audit.ts` plus its spec make every mutation record an
  action or say why it doesn't.
- **Test:** `audit.spec.ts`, `permissions.spec.ts`, the `todos` /
  `admin` API e2e, and the profile browser spec.
- **Debug:** `docs/features/account.md`.
- **Verification:** green; see the repo fragment of the same day.
