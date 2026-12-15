import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@gapi/core';
import type { ActivityAction } from '@starter/shared';
import { Observable, of, OperatorFunction } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

import type { IUserType } from '../base';
import { now } from '../base';
import { LiveChanges } from '../changes';
import { Stores } from '../database';

/** One line of the audit trail (`activity`). */
export interface ActivityRecord {
  id: string;
  /** Whose data it is (the owner). A multi-tenant app adds the tenant id. */
  userId: string;
  at: string;
  /** Who did it: a name or an e-mail. */
  actor: string;
  action: ActivityAction;
  /** The thing it happened to (a todo title). */
  subject: string | null;
  /** The specifics (which fields). Never a secret. */
  detail: string | null;
}

export interface ActivityEntry {
  /** What happened: one code of `ACTIVITY_ACTIONS` (@starter/shared). */
  action: ActivityAction;
  subject?: string | null;
  detail?: string | null;
}

/**
 * The audit trail: who changed what, and when. Append-only. A failed write
 * is logged, never turned into a failed change. Every mutation either
 * records here or says why not (auth/permissions/audit.ts + its spec).
 */
@Injectable()
export class AuditLog {
  constructor(
    @Inject(Stores) private stores: Stores,
    private changes: LiveChanges,
  ) {}

  private get activity() {
    return this.stores.collection<ActivityRecord>('activity');
  }

  record(user: IUserType, entry: ActivityEntry): Observable<void> {
    const id = randomUUID();
    return this.activity
      .insert({
        id,
        userId: user.id,
        at: now(),
        actor: user.name || user.email || user.id,
        action: entry.action,
        subject: entry.subject ?? null,
        detail: entry.detail ?? null,
      })
      .pipe(
        // the person's own activity list (every open tab of theirs)
        switchMap(() =>
          this.changes.tell([user.id], {
            kind: 'Activity',
            action: 'CREATED',
            ids: [id],
          }),
        ),
        map(() => undefined),
        catchError((e: Error) => {
          console.error('[audit] not recorded:', e.message);
          return of(undefined);
        }),
      );
  }

  /**
   * In a pipe, after the change was saved: record it, pass the saved value
   * on. The entry may be built from the saved value.
   *
   *   this.todos.insert(todo).pipe(
   *     this.audit.after(user, { action: 'TODO_CREATED', subject: todo.title }),
   *   )
   */
  after<T>(
    user: IUserType,
    entry: ActivityEntry | ((saved: T) => ActivityEntry),
  ): OperatorFunction<T, T> {
    return switchMap((saved: T) =>
      this.record(
        user,
        typeof entry === 'function' ? entry(saved) : entry,
      ).pipe(map(() => saved)),
    );
  }

  /** The caller's own trail, newest first. */
  mine(user: IUserType, limit = 50): Observable<ActivityRecord[]> {
    return this.activity
      .find({ userId: user.id })
      .pipe(
        map((rows) =>
          rows
            .sort((a, b) => b.at.localeCompare(a.at))
            .slice(0, Math.min(Math.max(limit, 1), 500)),
        ),
      );
  }
}
