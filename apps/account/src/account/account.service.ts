import { Inject, Injectable } from '@gapi/core';
import type { IUserType } from '@starter/server';
import { now } from '@starter/server';
import { AuditLog } from '@starter/server';
import { Stores } from '@starter/server';
import type { IActivity, IMe } from '@starter/shared';
import { Observable, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

/**
 * An account as the app knows it (`users`): written when the person signs
 * in, so the admin panel can list people. The source of truth for who they
 * are stays the sign-in provider (Firebase) - this is a record of use.
 */
export interface UserRecord {
  id: string;
  email: string | null;
  name: string | null;
  picture: string | null;
  /** The language they last used - e-mails and pushes are written in it. */
  language: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

const GUEST_VIEWER = {
  id: 'guest',
  role: 'GUEST',
  email: null,
  emailVerified: false,
  name: null,
  picture: null,
};

@Injectable()
export class AccountService {
  constructor(
    @Inject(Stores) private stores: Stores,
    private audit: AuditLog,
  ) {}

  private get users() {
    return this.stores.collection<UserRecord>('users');
  }

  /** Who is calling. A signed-in person is recorded (first / last seen). */
  me(user: IUserType | undefined): Observable<IMe> {
    if (!user || (user.type !== 'USER' && user.type !== 'ADMIN')) {
      return of({ viewer: GUEST_VIEWER, firstSeenAt: null });
    }
    const viewer = {
      id: user.id,
      role: user.type,
      email: user.email ?? null,
      emailVerified: !!user.emailVerified,
      name: user.name ?? null,
      picture: user.picture ?? null,
    };
    const at = now();
    const seen = {
      email: viewer.email,
      name: viewer.name,
      picture: viewer.picture,
      language: user.lang,
      lastSeenAt: at,
    };
    return this.users
      .insertIfAbsent({ id: user.id, ...seen, firstSeenAt: at })
      .pipe(
        switchMap((inserted) =>
          inserted
            ? of({ firstSeenAt: at })
            : this.users.update({ id: user.id }, seen),
        ),
        map((record) => ({ viewer, firstSeenAt: record?.firstSeenAt ?? at })),
        // the sign-in must not fail because the record could not be written
        catchError((e: Error) => {
          console.error('[account] not recorded:', e.message);
          return of({ viewer, firstSeenAt: null });
        }),
      );
  }

  /** The caller's own audit trail. */
  activity(user: IUserType, limit?: number | null): Observable<IActivity[]> {
    return this.audit
      .mine(user, limit ?? 50)
      .pipe(map((rows) => rows.map(({ userId: _owner, ...row }) => row)));
  }
}
