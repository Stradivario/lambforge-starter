---
name: auth-permissions
description: The auth and permission model - Firebase ID tokens (the Lambforge accounts project) with two-step verification, the gateway forwarding a `user` header, account roles GUEST/USER/ADMIN/SYSTEM, default-deny permission maps (@gapi/ac), the audit map, and ownership in the service (every query carries `userId`). USE BEFORE adding or changing a resolver's access, a role, admin-only fields, whose data a caller may touch, or when a call answers "Sign in required" / "Not allowed", or everyone is suddenly a GUEST.
---

# Auth and permissions

Doc: `docs/features/platform-auth.md`. Code: `apps/api/src/app/auth/`,
`apps/gateway/src/index.ts`, `apps/frontend/src/app/core/{auth,session}`.

## How identity flows

1. The browser signs in with Firebase (`core/auth/platform-auth.ts`: Google
   or e-mail + password) and sends `Authorization: Bearer <ID token>` and
   `x-lang` on every request (`core/core.module.ts`).
2. **Deployed:** the gateway's auth function verifies the token (Google's
   public keys) and forwards a JSON `user` header `{ user_id, email,
   email_verified, name, picture }`; the scheduler's `x-service-key`
   becomes `{ system: true }`. The `api` lambda is `network: ['private']`
   and trusts that header (`src/modes/api.ts` sets
   `TRUST_GATEWAY_USER_HEADER=true`).
3. **Local** (`src/main.ts`): no gateway; the API verifies the Bearer token
   (and the service key) itself and ignores any `user` header.
4. `ON_REQUEST_HANDLER` (`auth.providers.ts` -> `auth-context.ts`
   `buildContext`) puts the caller in `context.user` (`IUserType` in
   `app.context.ts`): `{ id, type, email, emailVerified, name, lang, via }`.
   No / invalid token = GUEST. ADMIN = a **verified** e-mail in
   `PLATFORM_ADMIN_EMAIL`. `via: 'mcp'` = an AI assistant (skill `mcp-server`).
5. `RESOLVER_HOOK` checks every resolver against the role's map.
6. **WebSockets** never pass the gateway: `auth/subscription-auth.ts`
   verifies the socket's own token (connection params) - skill `subscriptions`.

No guards or interceptors: these hooks plus the maps are the door.

## Two layers

| Layer | Question | Where |
|---|---|---|
| Account role (GUEST < USER < ADMIN; SYSTEM apart) | may this kind of caller call this field at all? | `permissions/{guest,user,admin,system}.ts`, checked by `RESOLVER_HOOK` |
| Ownership | is this record the caller's? | the service: every store call carries `userId: user.id`; another person's record answers "not found" |

```ts
// TodosService.own - the caller's record or "not found", never "forbidden"
return this.todos.findOne({ id, userId: user.id }).pipe(
  map((todo) => { if (!todo) throw notFound(user.lang, 'thing.todo'); return todo; }),
);
```

Groups of people sharing data (a workspace with members and roles) are a
third layer the starter does not ship: skill `multi-tenancy`.

## Permission maps (`src/app/auth/permissions/`)

`guest.ts` < `user.ts` < `admin.ts`, each spreading the one below; `system.ts`
= GUEST + `runDailyJobs`. **A resolver missing from a map is denied.**

```ts
export const USER: RolePermissions = {
  ...GUEST,
  todos: query,
  createTodo: mutation,
  todoChanged: subscription,   // { subscription: { enabled: true } }
};
```

- Keys are typed by the generated `IQuery & IMutation & ISubscription`:
  introspect first (`npm run introspect` + `npm run build:shared`).
- Admin-only: the field only in `admin.ts`, AND the service checks again
  (`AdminService` refuses with `refusal(user.lang, 'error.admin-only',
  undefined, 'forbidden')`).
- `audit.ts` (`MUTATION_AUDIT`): every mutation lists the `ACTIVITY_ACTIONS`
  it records, or `{ none: 'why' }`. `audit.spec.ts` fails otherwise.
- `permissions.spec.ts` pins what GUEST and SYSTEM reach: adding to them
  is a decision.

## Checklist: a new resolver

1. Controller method (thin) - `user` from `context`.
2. Entry in every role map that may call it; the mutation in `audit.ts`.
3. The service scopes every store call by `userId` (or the tenant).
4. An e2e case: "another person's record answers not found", a guest gets
   `Sign in required` (`apps/api/e2e/todos.e2e-spec.ts`, `auth.e2e-spec.ts`).

## Rules

- Never trust an owner / role from arguments or from the client.
- `TRUST_GATEWAY_USER_HEADER` is set only by `src/modes/api.ts` (and to
  `false` by `modes/subscriptions.ts`). Never put it in the `environment`
  secret, never deploy `src/main.ts`, never make `api` public.
- Keep `apps/gateway/src/index.ts` (what is forwarded) and
  `auth-context.ts` (`userFromGatewayHeader`) in sync.
- `_service` and `status` stay in `guest.ts` (the gateway's SDL probe, the
  runtime health check).
- Two-step sign-in: the first step fails with
  `auth/multi-factor-auth-required`; `secondFactors(error)` /
  `verifySecondFactor` in `platform-auth.ts` resolve it from THAT error,
  which the sign-in card keeps.

## Debug

| Symptom | Look at |
|---|---|
| Everyone is GUEST when deployed | gateway log `[gateway] rejected token` (wrong `FIREBASE_PROJECT_ID` in the secret); `api` built from `main.ts` |
| Everyone is GUEST locally | the frontend's Firebase project differs from the API's `FIREBASE_PROJECT_ID`; API log `[auth] rejected token` |
| `Sign in required` for a signed-in user | the field is missing from `permissions/user.ts` |
| `Not allowed` | the role's map lacks it (ADMIN-only, SYSTEM-only) |
| An admin is only a USER | e-mail not verified, or not in `PLATFORM_ADMIN_EMAIL` |
| `auth/unauthorized-domain` at sign-in | the host is missing from the Firebase project's authorized domains |
