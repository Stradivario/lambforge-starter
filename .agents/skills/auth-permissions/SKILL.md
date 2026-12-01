---
name: auth-permissions
description: The auth and permission model - Firebase ID tokens, the gateway forwarding a `user` header, the two API entry files (deployed vs local), roles GUEST/USER/ADMIN, default-deny permission maps (@gapi/ac), owner scoping. USE BEFORE adding or changing a resolver's access, a role, admin-only fields, tenant / company membership checks, or when a call answers "Sign in required" / "Not allowed", or everyone is suddenly a GUEST.
---

# Auth and permissions

Doc: `docs/features/platform-auth.md`. Code: `apps/api/src/app/auth/`,
`apps/gateway/src/index.ts`, `apps/frontend/src/app/core/{auth,session}`.

## How identity flows

1. The browser signs in with Firebase (`core/auth/platform-auth.ts`, lazy) and
   sends `Authorization: Bearer <ID token>` on every request (`core.module.ts`).
2. **Deployed:** the gateway's auth function verifies the token (Google's
   public keys, no service account) and forwards a JSON `user` header
   `{ user_id, email, email_verified, name, picture }`. The API is
   `network: ['private']` and trusts that header (`src/main.api.ts` ->
   `modes/api.ts`).
3. **Local:** there is no gateway; `src/main.ts` verifies the Bearer token
   itself and ignores any `user` header.
4. `ON_REQUEST_HANDLER` (`auth.providers.ts`) puts the caller in
   `context.user` `{ id, type: 'GUEST' | 'USER' | 'ADMIN', email, ... }`.
   No / invalid token = GUEST. ADMIN = a **verified** email listed in
   `PLATFORM_ADMIN_EMAIL`.
5. `RESOLVER_HOOK` checks every resolver against the role's permission map.
6. **WebSockets** never pass the gateway: `auth/subscription-auth.ts`
   verifies the socket's own Bearer token (connection params) in every mode
   and that becomes the context of its subscriptions (skill `subscriptions`).

There are no guards or interceptors: these two hooks plus the maps are the
whole authorization layer.

## Permission maps (`src/app/auth/permissions/`)

`guest.ts` < `user.ts` < `admin.ts`, each spreading the one below.
**A resolver missing from a map is denied for that role.**

```ts
export const USER: RolePermissions = {
  ...GUEST,
  notes: { query: { enabled: true } },
  companyNotes: {
    query: {
      enabled: true,
      // refuse unless the caller belongs to the company in the arguments
      validators: [(args, context) => isMember(context.user, args.companyId)],
    },
  },
};
```

- Keys are typed by the generated `IQuery & IMutation & ISubscription`:
  introspect first. A subscription: `{ subscription: { enabled: true } }`.
- Role decisions live in the maps; services know no roles. A service still
  scopes every query by the owner / tenant id it is given.
- A validator may be async and may use `Container.get(Service)`.

## Checklist: a new resolver

1. Controller method (thin) - owner from `context.user.id`.
2. Entry in every role map that may call it (`user.ts`, or only `admin.ts`).
3. A resource id in the arguments: the repository query carries the owner /
   tenant too (`deleteOne({ _id, ownerId })`), so a guessed id finds nothing.
4. `permissions.spec.ts` if a GUEST may reach it (that list is pinned), and a
   case in `apps/api/e2e/auth.e2e-spec.ts` / the feature's e2e
   ("another user cannot").

## Rules

- Never trust an owner / role from arguments or from the client.
- `TRUST_GATEWAY_USER_HEADER` is set only by `src/modes/api.ts`. Never set it
  in the `environment` secret, never deploy `src/main.ts`, never make the
  `api` lambda public (the public one is `api-subscriptions`, which trusts
  no header): anyone could then send a `user` header.
- Keep `apps/gateway/src/index.ts` (what is forwarded) and
  `auth-context.ts` (`userFromGatewayHeader`) in sync.
- The gateway's SDL probe and the runtime health check are anonymous:
  `_service` and `status` stay in `guest.ts`.

## Debug

| Symptom | Look at |
|---|---|
| Everyone is GUEST when deployed | the gateway log `[gateway] rejected token` (wrong `FIREBASE_PROJECT_ID` in the `environment` secret); the API deployed from `main.ts` instead of `main.api.ts` |
| Everyone is GUEST locally | the frontend's Firebase project differs from the API's `FIREBASE_PROJECT_ID`; API log `[auth] rejected token` |
| `Sign in required` for a signed-in user | the field is missing from `permissions/user.ts` |
| An admin is only a USER | email not verified, or not in `PLATFORM_ADMIN_EMAIL` |
