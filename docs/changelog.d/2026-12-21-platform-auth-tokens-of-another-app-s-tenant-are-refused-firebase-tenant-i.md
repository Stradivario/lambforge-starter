## 2026-12-21 - platform-auth: Tokens of another app's tenant are refused; FIREBASE_TENANT_ID for Lambforge Auth

**Feature:** platform-auth · **Type:** feat

- The token check (`firebase-token.ts`, and the gateway where there is one) uses `tenantAllowed`: `FIREBASE_TENANT_ID` set = only that tenant's people; unset = only people without a tenant. Lambforge plan 88 (Lambforge Auth) puts apps' people into the accounts project as Identity Platform tenants; their tokens have the same iss / aud.
- **Test:** `tenant-allowed.spec.ts`.
- **Debug:** `Firebase token of another tenant`; a gateway forwards no user.
- **Verification:** test + lint + typecheck green.
