# Sign-in, roles and permissions

**Status:** live 2026-11-30 · **Feature:** `platform-auth`

Users sign in with Google or email + password (Firebase Auth). The API
knows three roles - GUEST, USER, ADMIN - and refuses every resolver that a
role's permission map does not list. There is no user collection: identity
is the verified Firebase ID token.

## How it works

1. Frontend: `SessionService` (`@core/session`) lazily loads
   `core/auth/platform-auth.ts` (the Firebase SDK is its own bundle chunk),
   waits for Firebase to restore the session, then asks the API `viewer` -
   the role is the API's answer, never the client's guess. Every request
   carries `Authorization: Bearer <ID token>` (`core/core.module.ts`).
2. Deployed: the gateway verifies the token and forwards a JSON `user` header;
   the private API trusts it (`src/main.api.ts` -> `modes/api.ts`).
   Local: the API (`src/main.ts`) verifies the token itself and ignores any
   `user` header.
3. `ON_REQUEST_HANDLER` builds `context.user`; `RESOLVER_HOOK` checks the
   field against the role's map (`apps/api/src/app/auth/auth.providers.ts`).
4. WebSockets (subscriptions) never pass the gateway: the socket sends the
   same token as a connection param and `auth/subscription-auth.ts` verifies
   it, in every mode (`subscriptions.md`).
5. `<app-shell protected>` shows the sign-in card to a GUEST - that is only
   the UI; the API is what refuses.

Roles: no / invalid token = GUEST; a valid token = USER; a valid token whose
email is **verified** and listed in `PLATFORM_ADMIN_EMAIL` = ADMIN.

## Files

- `apps/api/src/app/auth/` - `auth.config.ts`, `auth-context.ts`
  (`resolveUser`), `firebase-token.ts`, `auth.providers.ts`,
  `permissions/{guest,user,admin}.ts`, `viewer.controller.ts`.
- `apps/api/src/main.ts`, `src/main.api.ts`, `src/modes/api.ts` - the two
  entry files.
- `apps/gateway/src/index.ts` - the edge check.
- `apps/frontend/src/app/core/auth/`, `core/session/`,
  `shared/components/{app-shell,sign-in}/`.

## Config

| Where | Key | Meaning |
|---|---|---|
| `environment` secret / `apps/api/.env` | `FIREBASE_PROJECT_ID` | project whose tokens are accepted (default: the Lambforge accounts project) |
| same | `PLATFORM_ADMIN_EMAIL` | comma-separated admin emails |
| same (tests only) | `FIREBASE_JWKS_URL` | where the signing keys are fetched; default Google's. The e2e suite points it at its own issuer |
| frontend build env | `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID` | your own Firebase web app |

The gateway reads `FIREBASE_PROJECT_ID` from the same secret. The site's host
must be in the Firebase project's authorized domains for Google sign-in.

## How to test

`npx nx test api` (`auth-context.spec.ts`, `permissions.spec.ts`),
`npx nx test gateway`, `npm run e2e:api` (`auth.e2e-spec.ts`: probes pass,
guests refused, forged `user` header ignored by the local entry, admin only
from a verified email; `subscriptions.e2e-spec.ts`: a really signed token is
a USER, an expired / other-project token is not), `npx nx e2e frontend -- notes.spec.ts` (the gate).
A real sign-in is a manual check: `npm start`, open `/notes`.

## How to debug

Skill `auth-permissions`, table *Debug*. Log prefixes: `[auth] rejected
token` (API, local entry), `[gateway] rejected token`.

## Security model

- Default deny: a field missing from a role map is refused.
- The `user` header is trusted only by the deployed entry of a PRIVATE
  lambda. `permissions.spec.ts` pins what a GUEST can reach.
- Tokens are verified against Google's public keys (signature, issuer,
  audience, expiry); no service account, nothing stored.

## Known limits

No MFA prompt, no password reset / sign-up screen (accounts are created in
Firebase), roles are global - a per-tenant role needs a membership model
(skill `new-app`).
