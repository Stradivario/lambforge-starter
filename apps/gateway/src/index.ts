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
 *                 (only for a valid token; the subgraphs map it to USER /
 *                 ADMIN - packages/server/src/auth/auth-context.ts, keep the
 *                 two in sync), or { system: true } for a lambda of ours
 *                 that proves itself with the `x-service-key` header
 *                 (secret SERVICE_KEY; none in the starter yet)
 *   authorization the original header
 *   x-lang        the language the caller reads (the API answers in it).
 * No / invalid token -> no `user` header -> the API treats the caller as GUEST.
 *
 * Subscriptions are NOT proxied (the runtime runs without them): a client
 * keeps its WebSocket on a public subscriptions lambda.
 */
import { timingSafeEqual } from 'node:crypto';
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

export type ForwardedHeaders = {
  user?: string;
  authorization?: string;
  'x-lang'?: string;
  'x-lambforge-via'?: string;
};

/** Default: the Lambforge platform's accounts project (see packages/server/src/auth/auth.config.ts). */
const DEFAULT_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ?? 'graphql-server-2ea53';
/** Lambforge Auth (Lambforge plan 88): the tenant whose people this app
    accepts; unset = only people without a tenant. */
const TENANT_ID = process.env.FIREBASE_TENANT_ID?.trim() || undefined;

/** A token's `firebase.tenant` matches this app's tenant (or both none). */
export const tenantAllowed = (
  firebase: unknown,
  expected: string | undefined = TENANT_ID,
): boolean => {
  const tenant = (firebase as { tenant?: unknown } | null | undefined)?.tenant;
  const actual = typeof tenant === 'string' && tenant ? tenant : undefined;
  return actual === (expected || undefined);
};

/* Module scope: built once per pod, keys cached by jose. */
const JWKS = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
  ),
);

interface Settings {
  /** The Firebase project whose tokens we accept. */
  projectId: string;
  /** What a lambda of ours sends as `x-service-key`; empty = nobody is SYSTEM. */
  serviceKey: string;
}

/**
 * The federation runtime does not copy secrets into process.env, so the
 * `environment` secret is read ONCE per pod (a missing secret or key falls
 * back to the defaults: the platform's accounts project, no service key).
 */
let settings$: Observable<Settings> | null = null;
function settings(context: FederationContext): Observable<Settings> {
  const defaults: Settings = {
    projectId: DEFAULT_PROJECT_ID,
    serviceKey: process.env.SERVICE_KEY ?? '',
  };
  settings$ ??= defer(
    () => context.getSecret?.('environment') ?? Promise.resolve(null),
  ).pipe(
    map((env) => ({
      projectId: env?.FIREBASE_PROJECT_ID?.trim() || defaults.projectId,
      serviceKey: env?.SERVICE_KEY?.trim() || defaults.serviceKey,
    })),
    catchError(() => of(defaults)),
    shareReplay(1),
  );
  return settings$;
}

/** Equal, without telling an attacker how many characters matched. */
function sameKey(sent: string, expected: string): boolean {
  if (!sent || !expected) return false;
  const a = Buffer.from(sent);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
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
      payload.sub && tenantAllowed(payload['firebase'])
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

/** `x-lang` if the app sent one, else the browser's first language. */
function language(headers: FederationContext['request']['headers']) {
  const lang = header(headers, 'x-lang') || header(headers, 'accept-language');
  // a header value we pass on: letters and dashes only
  const code = lang.split(',')[0].trim().slice(0, 5);
  return /^[A-Za-z-]+$/.test(code) ? { 'x-lang': code } : {};
}

/**
 * The MCP runtime stamps `x-lambforge-via: mcp` on everything an AI
 * assistant sends. Passed on, so a service can keep something for people
 * only (`user.via === 'mcp'` -> `error.people-only`, skill `mcp-server`).
 */
function via(headers: FederationContext['request']['headers']) {
  return header(headers, 'x-lambforge-via') === 'mcp'
    ? { 'x-lambforge-via': 'mcp' }
    : {};
}

export function forwardedHeaders(
  context: FederationContext,
): Observable<ForwardedHeaders> {
  const { headers } = context.request;
  const authorization = header(headers, 'authorization');
  const token = authorization.replace(/^Bearer\s+/i, '').trim();
  const serviceKey = header(headers, 'x-service-key');
  const lang = { ...language(headers), ...via(headers) };
  const hasToken = !!token && token !== 'undefined' && token !== 'null';
  if (!hasToken && !serviceKey) {
    return of({ ...(authorization ? { authorization } : {}), ...lang });
  }
  return settings(context).pipe(
    switchMap(({ projectId, serviceKey: expected }) =>
      // a lambda of ours: no person (packages/server auth/permissions/system.ts)
      sameKey(serviceKey, expected)
        ? of({ system: true } as Record<string, unknown>)
        : hasToken
          ? verifyToken(token, projectId)
          : of(null),
    ),
    map((user) => ({
      ...(user ? { user: JSON.stringify(user) } : {}),
      ...(authorization ? { authorization } : {}),
      ...lang,
    })),
  );
}

/** The runtime awaits a Promise: convert at the very end (RxJS first). */
export default function (context: FederationContext) {
  return firstValueFrom(forwardedHeaders(context));
}
