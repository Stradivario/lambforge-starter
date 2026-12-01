import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import type { GraphqlContext, IUserType } from '@app/app.context';

import { AUTH_CONFIG, isPlatformAdmin } from './auth.config';
import { verifyFirebaseIdToken } from './firebase-token';

export type Headers = Record<string, string | string[] | undefined>;

export const GUEST: IUserType = { id: 'guest', type: 'GUEST' };

function header(headers: Headers, name: string): string | undefined {
  const v = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
}

/** What the gateway forwards as the JSON `user` header (apps/gateway). */
interface GatewayUser {
  user_id?: string;
  uid?: string;
  id?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

/** The gateway already verified the caller; map its identity to a role. */
export function userFromGatewayHeader(raw: string): IUserType {
  try {
    const u = JSON.parse(raw) as GatewayUser;
    const id = u.user_id ?? u.uid ?? u.id;
    if (!id) return GUEST;
    // Same rule as the standalone path: only a verified email is admin.
    const admin = u.email_verified === true && isPlatformAdmin(u.email);
    return {
      id: String(id),
      type: admin ? 'ADMIN' : 'USER',
      email: u.email,
      name: u.name,
      picture: u.picture,
    };
  } catch {
    return GUEST;
  }
}

/**
 * Who is calling. Two sources, in order:
 *  1. Behind the federation gateway (TRUST_GATEWAY_USER_HEADER=true): the
 *     gateway already verified the caller and forwards a JSON `user` header.
 *  2. Standalone (local dev) and EVERY WebSocket (`socket`): a Firebase ID
 *     token in `Authorization: Bearer <token>`, verified here.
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
    return of(raw ? userFromGatewayHeader(raw) : GUEST);
  }

  const token = header(headers, 'authorization')
    ?.replace(/^Bearer\s+/i, '')
    .trim();
  if (!token || token === 'undefined' || token === 'null') return of(GUEST);
  return verifyFirebaseIdToken(token).pipe(
    map((id): IUserType => ({
      id: id.uid,
      // An admin email must be verified - anyone can register an
      // unverified email address with email/password sign-up.
      type: id.emailVerified && isPlatformAdmin(id.email) ? 'ADMIN' : 'USER',
      email: id.email,
      name: id.name,
      picture: id.picture,
    })),
    catchError((e: Error) => {
      console.warn('[auth] rejected token:', e.message);
      return of(GUEST);
    }),
  );
}

export function buildContext(
  headers: Headers,
  options: { socket?: boolean } = {},
): Observable<GraphqlContext> {
  return resolveUser(headers, options).pipe(map((user) => ({ user })));
}
