import { toLang } from '@starter/shared';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import type { GraphqlContext, IUserType } from '@app/app.context';

import { AUTH_CONFIG, isPlatformAdmin } from './auth.config';
import { verifyFirebaseIdToken } from './firebase-token';

export type Headers = Record<string, string | string[] | undefined>;

function header(headers: Headers, name: string): string | undefined {
  const v = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
}

/**
 * The language the caller reads: `x-lang` (the web app always sends it),
 * else a browser that asks for Bulgarian. Anything else - an agent over MCP,
 * curl, `accept-language: *` - is a machine: English.
 */
const langOf = (headers: Headers) => {
  const wanted = header(headers, 'x-lang');
  if (wanted) return toLang(wanted);
  return /^bg\b/i.test(header(headers, 'accept-language') ?? '') ? 'bg' : 'en';
};

/** What every caller carries, whoever they are. */
const base = (headers: Headers) => ({
  lang: langOf(headers),
  ...(header(headers, 'x-lambforge-via') === 'mcp' ? { via: 'mcp' } : {}),
});

export const guest = (headers: Headers = {}): IUserType => ({
  id: 'guest',
  type: 'GUEST',
  ...base(headers),
});

/** What the gateway forwards as the JSON `user` header (apps/gateway). */
interface GatewayUser {
  user_id?: string;
  uid?: string;
  id?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  /** The gateway verified the scheduler's service key. */
  system?: boolean;
}

/** The gateway already verified the caller; map its identity to a role. */
export function userFromGatewayHeader(
  raw: string,
  headers: Headers = {},
): IUserType {
  try {
    const u = JSON.parse(raw) as GatewayUser;
    if (u.system === true) {
      return { id: 'system', type: 'SYSTEM', ...base(headers) };
    }
    const id = u.user_id ?? u.uid ?? u.id;
    if (!id) return guest(headers);
    // Same rule as the standalone path: only a verified email is admin.
    const admin = u.email_verified === true && isPlatformAdmin(u.email);
    return {
      id: String(id),
      type: admin ? 'ADMIN' : 'USER',
      email: u.email,
      emailVerified: u.email_verified === true,
      name: u.name,
      picture: u.picture,
      ...base(headers),
    };
  } catch {
    return guest(headers);
  }
}

/**
 * Who is calling. Three sources, in order:
 *  1. Behind the federation gateway (TRUST_GATEWAY_USER_HEADER=true): the
 *     gateway already verified the caller and forwards a JSON `user` header.
 *  2. Standalone (local dev): the scheduler's `x-service-key` -> SYSTEM.
 *  3. Standalone and EVERY WebSocket (`socket`): a Firebase ID token in
 *     `Authorization: Bearer <token>`, verified here.
 * No (or an invalid) token = GUEST. What a GUEST may do is decided by the
 * permission maps (`auth/permissions`), not here.
 */
export function resolveUser(
  headers: Headers,
  { socket = false }: { socket?: boolean } = {},
): Observable<IUserType> {
  // A WebSocket never comes through the gateway: always verify its token.
  if (AUTH_CONFIG.TRUST_GATEWAY_USER_HEADER && !socket) {
    const raw = header(headers, 'user');
    return of(raw ? userFromGatewayHeader(raw, headers) : guest(headers));
  }

  const serviceKey = header(headers, 'x-service-key');
  if (
    !socket &&
    AUTH_CONFIG.SERVICE_KEY &&
    serviceKey === AUTH_CONFIG.SERVICE_KEY
  ) {
    return of({ id: 'system', type: 'SYSTEM', ...base(headers) });
  }

  const token = header(headers, 'authorization')
    ?.replace(/^Bearer\s+/i, '')
    .trim();
  if (!token || token === 'undefined' || token === 'null') {
    return of(guest(headers));
  }
  return verifyFirebaseIdToken(token).pipe(
    map((id): IUserType => ({
      id: id.uid,
      // An admin email must be verified - anyone can register an
      // unverified email address with email/password sign-up.
      type: id.emailVerified && isPlatformAdmin(id.email) ? 'ADMIN' : 'USER',
      email: id.email,
      emailVerified: id.emailVerified,
      name: id.name,
      picture: id.picture,
      ...base(headers),
    })),
    catchError((e: Error) => {
      console.warn('[auth] rejected token:', e.message);
      return of(guest(headers));
    }),
  );
}

export function buildContext(
  headers: Headers,
  options: { socket?: boolean } = {},
): Observable<GraphqlContext> {
  return resolveUser(headers, options).pipe(map((user) => ({ user })));
}
