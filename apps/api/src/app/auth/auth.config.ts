/**
 * Authentication settings (environment).
 *
 * Accounts are Firebase accounts. There is no user collection: a verified
 * Firebase identity is a USER, and an identity whose (verified) email is
 * listed in PLATFORM_ADMIN_EMAIL is an ADMIN. The default project is the
 * Lambforge platform's accounts project, so a Lambforge login works out of
 * the box; set FIREBASE_PROJECT_ID (API + gateway + frontend build) to use
 * your own.
 */
export const AUTH_CONFIG = {
  /** Firebase project whose ID tokens we accept (`aud` / `iss`). */
  FIREBASE_PROJECT_ID:
    process.env.FIREBASE_PROJECT_ID ?? 'graphql-server-2ea53',
  /**
   * Where the token-signing public keys come from (a JWKS URL). Default:
   * Google's `securetoken` keys, which sign every Firebase ID token. Only
   * the e2e suite changes it, to verify tokens it signs itself.
   */
  FIREBASE_JWKS_URL:
    process.env.FIREBASE_JWKS_URL ??
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
  /** Comma-separated admin emails (case-insensitive). */
  PLATFORM_ADMIN_EMAIL: (process.env.PLATFORM_ADMIN_EMAIL ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  /**
   * Behind the federation gateway the API is a private lambda and the
   * gateway has already verified the caller: it forwards the identity as a
   * JSON `user` header. Trust that header ONLY when this service is not
   * reachable from the outside - set by src/modes/api.ts (the deployed
   * entry), never by hand on a public lambda.
   */
  TRUST_GATEWAY_USER_HEADER: process.env.TRUST_GATEWAY_USER_HEADER === 'true',
  /**
   * The key the scheduler lambda proves itself with (`x-service-key`): the
   * caller becomes SYSTEM, which may run the daily jobs and nothing else.
   * Empty = nobody is SYSTEM. Deployed, the gateway checks it; locally the
   * API does.
   */
  SERVICE_KEY: process.env.SERVICE_KEY ?? '',
};

export function isPlatformAdmin(email?: string | null): boolean {
  return (
    !!email && AUTH_CONFIG.PLATFORM_ADMIN_EMAIL.includes(email.toLowerCase())
  );
}
