## 2026-12-15 - platform-auth: A page for signed-in people opens only through its route guard: SignedInGuard / AdminGuard wait for the token, a guest goes to /sign-in?next=...

**Feature:** platform-auth · **Type:** fix

- `core/navigation/guards.ts`: `SignedInGuard` (todos, notifications,
  profile) and `AdminGuard` (admin) share `PersonGuard`: dispatch
  `appStarted`, wait until the app knows who is here (`state.me !== null` =
  the token is ready), then open the page - so a page's `enterX` effect
  never asks as a GUEST on a direct visit / reload, and no effect waits for
  the token itself. A guest goes to `/sign-in?next=<the address>` (static
  `Outlet.go`, keeps the query string), a wrong role home. The guard checks
  only its own pages (`isCurrent`): `/` with lazy children matches every
  address as a prefix.
- New public route `/sign-in` (`sign-in/sign-in-page.component.ts`): the
  sign-in card; once signed in it goes to `next` - an in-app path only
  (`afterSignIn`, `signInPath` in `core/navigation/pages.ts`; `//host`
  goes home). `<app-shell protected>` stays as the fallback for a sign-out
  while on the page.
- Shared with lambforge-starter-simple (`starter-sync.json`): the generic half belongs there too - `npm run sync:check` lists the drift.
- **Test:** `npx nx e2e frontend -- shell.spec.ts` (a guest on `/` and
  `/profile?tab=push` -> `/sign-in?next=...` without asking for the page's
  data; `next` honoured, `//evil.example` refused; a USER off `/admin`).
- **Debug:** `Sign in required` only on a reload = the route lacks its
  guard; a redirect loop = a guard that does not check `isCurrent`.
- **Verification:** `npm run e2e:frontend` green, lint + typecheck green.
