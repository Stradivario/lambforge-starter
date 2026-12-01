/**
 * The federation gateway's auth function.
 *
 * Runs on the `nodejs-graphql-federation` runtime (Apollo gateway). The
 * runtime composes the supergraph from the subgraphs in lambforge.yaml and
 * calls this default export on EVERY request; each key of the returned object
 * is forwarded to every subgraph as a request header.
 *
 * We verify the caller's Firebase ID token against Google's public
 * securetoken keys - no service account, no database - and forward:
 *   user          JSON identity { user_id, email, email_verified, name, picture }
 *                 (only for a valid token; apps/api maps it to USER / ADMIN -
 *                 src/app/auth/auth-context.ts, keep the two in sync)
 *   authorization the original header.
 * No / invalid token -> no `user` header -> the API treats the caller as GUEST.
 *
 * Subscriptions are NOT proxied (the runtime runs without them): a client
 * keeps its WebSocket on a public subscriptions lambda.
 */
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { defer, firstValueFrom, Observable, of } from 'rxjs';
import { catchError, map, shareReplay, switchMap } from 'rxjs/operators';

export interface FederationContext {
  request: {
    headers: Record<string, string | string[] | undefined>;
    body?: { operationName?: string } & Record<string, unknown>;
  };
  /** Mounted secret by name (lambforge.yaml `secrets`). */
  getSecret?: <T = Record<string, string>>(name: string) => Promise<T>;
}

export type ForwardedHeaders = { user?: string; authorization?: string };

/** Default: the Lambforge platform's accounts project (see apps/api auth.config.ts). */
const DEFAULT_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ?? 'graphql-server-2ea53';

/* Module scope: built once per pod, keys cached by jose. */
const JWKS = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
  ),
);

/**
 * The Firebase project whose tokens we accept. The federation runtime does
 * not copy secrets into process.env, so the `environment` secret is read ONCE
 * per pod (a missing secret or key falls back to the default).
 */
let projectId$: Observable<string> | null = null;
function firebaseProjectId(context: FederationContext): Observable<string> {
  projectId$ ??= defer(
    () => context.getSecret?.('environment') ?? Promise.resolve(null),
  ).pipe(
    map((env) => env?.FIREBASE_PROJECT_ID?.trim() || DEFAULT_PROJECT_ID),
    catchError(() => of(DEFAULT_PROJECT_ID)),
    shareReplay(1),
  );
  return projectId$;
}

function header(
  headers: FederationContext['request']['headers'],
  name: string,
): string {
  const v = headers[name] ?? headers[name.toLowerCase()];
  return (Array.isArray(v) ? v[0] : v) ?? '';
}

/** The identity of a valid token, or null (expired, wrong project, garbage). */
export function verifyToken(
  token: string,
  projectId = DEFAULT_PROJECT_ID,
): Observable<Record<string, unknown> | null> {
  return defer(() =>
    jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    }),
  ).pipe(
    map(({ payload }) =>
      payload.sub
        ? {
            user_id: payload.sub,
            email: payload['email'],
            email_verified: payload['email_verified'] === true,
            name: payload['name'],
            picture: payload['picture'],
          }
        : null,
    ),
    catchError((e: Error) => {
      console.warn('[gateway] rejected token:', e.message);
      return of(null);
    }),
  );
}

export function forwardedHeaders(
  context: FederationContext,
): Observable<ForwardedHeaders> {
  const authorization = header(context.request.headers, 'authorization');
  const token = authorization.replace(/^Bearer\s+/i, '').trim();
  if (!token || token === 'undefined' || token === 'null') {
    return of(authorization ? { authorization } : {});
  }
  return firebaseProjectId(context).pipe(
    switchMap((projectId) => verifyToken(token, projectId)),
    map((user) => ({
      ...(user ? { user: JSON.stringify(user) } : {}),
      authorization,
    })),
  );
}

/** The runtime awaits a Promise: convert at the very end (RxJS first). */
export default function (context: FederationContext) {
  return firstValueFrom(forwardedHeaders(context));
}
