import { createRemoteJWKSet, jwtVerify } from 'jose';
import { defer, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { AUTH_CONFIG } from './auth.config';

/**
 * Verify a Firebase ID token without a service account: Firebase signs ID
 * tokens with Google's `securetoken` keys (public JWKS). We check the
 * signature, `iss` = https://securetoken.google.com/<project>, `aud` =
 * <project>, expiry, and a non-empty `sub`. Keys are fetched and cached by
 * jose (respecting the cache headers).
 */
const JWKS = createRemoteJWKSet(new URL(AUTH_CONFIG.FIREBASE_JWKS_URL));

export interface FirebaseIdentity {
  uid: string;
  email?: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

export function verifyFirebaseIdToken(
  token: string,
): Observable<FirebaseIdentity> {
  const project = AUTH_CONFIG.FIREBASE_PROJECT_ID;
  return defer(() =>
    jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${project}`,
      audience: project,
    }),
  ).pipe(
    map(({ payload }) => {
      if (!payload.sub) throw new Error('Firebase token without subject');
      return {
        uid: payload.sub,
        email: payload['email'] as string | undefined,
        emailVerified: payload['email_verified'] === true,
        name: payload['name'] as string | undefined,
        picture: payload['picture'] as string | undefined,
      };
    }),
  );
}
