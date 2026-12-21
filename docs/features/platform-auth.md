# Sign-in, roles and permissions

**Status:** built 2026-12-02 · **Feature:** `platform-auth` · skill
`auth-permissions`.

People sign in with Google or e-mail + password (Firebase Auth; by default
the Lambforge accounts project, so a Lambforge login works out of the box),
including accounts with two-step verification. The API knows four roles and
refuses every resolver a role's permission map does not list. Whose data a
person may touch is decided in the service: every query carries
`userId: user.id`.

## How it works

1. Frontend: `SessionService` (`core/session`) lazily loads
   `core/auth/platform-auth.ts` (the Firebase SDK is its own chunk), waits for
   Firebase to restore the session, then asks the API `me` - the role is the
   API's answer, never the client's guess. Every request carries
   `Authorization: Bearer <ID token>` and `x-lang` (`core/core.module.ts`);
   every WebSocket connect sends a fresh token as a connection param.
2. Deployed: the gateway verifies the token and forwards a JSON `user`
   header; the private subgraphs (`account`, `admin`, `todos`,
   `notifications`) trust it - each app's `src/mode.ts` sets
   `TRUST_GATEWAY_USER_HEADER=true`. Local: `apps/api` (never deployed)
   verifies the token itself and ignores any `user` header.
3. `ON_REQUEST_HANDLER` builds `context.user` (`resolveUser` in
   `packages/server/src/auth/auth-context.ts`); `RESOLVER_HOOK` checks the field against the
   role's map (`auth/auth.providers.ts`). A missing field = refused:
   `Sign in required` for a GUEST, `Not allowed` otherwise.
4. WebSockets never pass the gateway: `auth/subscription-auth.ts` verifies
   the socket's own token - the public `subscriptions` lambda sets
   `TRUST_GATEWAY_USER_HEADER=false` (`subscriptions.md`).
5. In the browser a page that needs a person has a guard on its route
   (`SignedInGuard`, `AdminGuard` in `core/navigation/guards.ts`): it starts
   the session, waits until the app knows who is here - the token is ready -
   and only then opens the page, so the page's requests never go out as a
   GUEST on a direct visit or a reload. A guest goes to
   `/sign-in?next=<the address>` (the sign-in card; signed in, back to
   `next` - an in-app path only), a wrong role home. `<app-shell protected>`
   is the fallback for a sign-out while on the page. That is only the UI;
   the API is what refuses.

| Role | Who | Map |
|---|---|---|
| GUEST | no / invalid token | `permissions/guest.ts`: `status`, `_service`, `viewer` |
| USER | a valid Firebase ID token | `permissions/user.ts`: the person's own data |
| ADMIN | a valid token whose e-mail is VERIFIED and listed in `PLATFORM_ADMIN_EMAIL` | `permissions/admin.ts`: USER + the admin panel |
| SYSTEM | a lambda of ours: `x-service-key` = `SERVICE_KEY` (checked by the gateway, or locally by `apps/api`) - nobody today: the door for a future webhook lambda (the scheduler asks over NATS) | `permissions/system.ts`: GUEST only |

`context.user` = `{ id, type, email, emailVerified, name, picture, lang,
via? }` (`packages/server/src/base/context.ts`); `via: 'mcp'` marks an AI assistant
(`assistant.md`). The audit map (`permissions/audit.ts`, `account.md`) is the
other half of every mutation's entry.

**Ownership.** The maps only say "a signed-in person may call it". Every
service query carries the owner (`{ id, userId: user.id }`), so another
person's record answers "not found". A multi-tenant app (groups of people,
roles inside a group) adds a membership check in the service and a layer
in `packages/server` - it is not in the starter (skill `multi-tenancy`).

**Two-step verification.** An account with a second factor (TOTP or phone)
gets `auth/multi-factor-auth-required`; the sign-in card asks for the code
(`secondFactors` / the resolver in `core/auth/platform-auth.ts`).

## Files

- `packages/server/src/auth/` - `auth.config.ts`, `auth-context.ts`
  (`resolveUser`, `userFromGatewayHeader`), `firebase-token.ts`,
  `auth.providers.ts`, `subscription-auth.ts`,
  `permissions/{guest,user,admin,system,audit,index}.ts` (+ specs).
- `apps/<app>/src/mode.ts` - each app's `TRUST_GATEWAY_USER_HEADER`;
  `apps/<app>/src/app.module.ts` - `providers: [...authProviders]`.
- `apps/gateway/src/index.ts` - the edge check.
- `apps/frontend/src/app/core/auth/` (`firebase.config.ts`,
  `platform-auth.ts`, `auth-token.ts`), `core/session/`,
  `shared/components/{app-shell,sign-in}/`, `core/navigation/guards.ts`.

## Config

| Where | Key | Meaning |
|---|---|---|
| `environment` secret / `apps/api/.env` (local) | `FIREBASE_PROJECT_ID` | the project whose tokens are accepted (default: the Lambforge accounts project); the gateway reads the same key |
| same | `PLATFORM_ADMIN_EMAIL` | comma-separated admin e-mails |
| same | `SERVICE_KEY` | a lambda of ours proving itself (none today); empty = nobody is SYSTEM |
| tests only | `FIREBASE_JWKS_URL` | where the signing keys come from; the e2e suites point it at their own issuer |
| frontend build env | `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID` | your own Firebase web app |

Every host people open must be in the Firebase project's authorized domains,
or sign-in answers `auth/unauthorized-domain`.

## How to test

```bash
npx nx test @starter/server -- auth permissions   # auth-context.spec, permissions.spec (what GUEST / SYSTEM reach), audit.spec
npx nx test gateway                   # the edge: tokens, the service key, forwarded headers
npx nx e2e frontend -- shell.spec.ts  # the guards: a guest -> /sign-in?next=..., back to `next`, a USER off /admin
npm run e2e:api                       # auth.e2e-spec, subscriptions.e2e-spec (real signed tokens)
npx nx e2e frontend -- shell.spec.ts  # the sign-in card, the navigation by role
```

A real sign-in is a manual check: `npm start`, open http://localhost:1234.

## How to debug

Skill `auth-permissions`, table *Debug*. Log prefixes: `[auth] rejected
token` (`apps/api` locally, `subscriptions` for sockets), `[gateway]
rejected token`.

| Symptom | Cause |
|---|---|
| `Sign in required` for a signed-in person | the field is missing from `permissions/user.ts`; only on a direct visit / reload: the page's route has no guard (`SignedInGuard`), so its effect asked before the token was ready |
| A guarded page loops / a public page asks for sign-in | a route with `children` matches as a prefix (`/` sees every address): the guard must check only its own pages (`isCurrent(route.path, pathname)` in `guards.ts`) |
| Everyone is a GUEST after a deploy | wrong `FIREBASE_PROJECT_ID` in the gateway's secret (`[gateway] rejected token`) |
| Admin panel refused | e-mail not verified or not in `PLATFORM_ADMIN_EMAIL` |
| A new field does not compile in a map | stale introspection: `npm run introspect` + `npm run build:shared` |

## Security model

- Default deny: a field missing from a role's map is refused.
- The `user` header is trusted only by a PRIVATE subgraph (its `mode.ts`);
  the public `subscriptions` lambda and the local `apps/api` never trust
  it. `permissions.spec.ts` pins what a GUEST and SYSTEM can reach.
- Tokens are verified against Google's public keys (signature, issuer,
  audience, expiry); no service account, nothing stored.
- ADMIN needs a verified e-mail - anyone can sign up an unverified address.

## Known limits

No sign-up or password-reset screen (accounts are created in Firebase /
the Lambforge console); roles are global.

## Tenants (Lambforge Auth, 2026-12-21)

The token check accepts only people of `FIREBASE_TENANT_ID` when it is set, and only people without a tenant when it is not (`tenantAllowed` in `firebase-token.ts`). Lambforge Auth (Lambforge plan 88) gives an app its own users as a tenant of the accounts project; tokens of another app's tenant are refused.
