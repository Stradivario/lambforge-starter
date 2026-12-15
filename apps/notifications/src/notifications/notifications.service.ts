import { Inject, Injectable } from '@gapi/core';
import type { NotificationRecord } from '@starter/server';
import type { IUserType } from '@starter/server';
import { LiveChanges, notFound } from '@starter/server';
import { Stores } from '@starter/server';
import type { INotification, INotificationPage } from '@starter/shared';
import { Observable } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

const sent = ({ userId: _userId, ...n }: NotificationRecord): INotification =>
  n;

/**
 * The inbox of ONE user. Everything is scoped
 * by `userId` from the verified caller - the rows are written by the
 * notifier layer (every domain tells people through it). Marking read
 * tells the person's devices `Notification UPDATED` (LiveChanges): the bell
 * and the inbox read the list - and its unread count - again.
 */
@Injectable()
export class NotificationsService {
  constructor(
    @Inject(Stores) private stores: Stores,
    private changes: LiveChanges,
  ) {}

  private get notifications() {
    return this.stores.collection<NotificationRecord>('notifications');
  }

  list(
    user: IUserType,
    limit?: number | null,
    unreadOnly?: boolean | null,
  ): Observable<INotificationPage> {
    return this.notifications.find({ userId: user.id }).pipe(
      map((all) => ({
        unread: all.filter((n) => !n.read).length,
        items: all
          .filter((n) => !unreadOnly || !n.read)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, Math.min(Math.max(limit ?? 50, 1), 200))
          .map(sent),
      })),
    );
  }

  markRead(user: IUserType, id: string): Observable<INotification> {
    return this.notifications
      .update({ id, userId: user.id }, { read: true })
      .pipe(
        map((n) => {
          if (!n) throw notFound(user.lang, 'thing.notification');
          return sent(n);
        }),
        switchMap((n) => this.read(user, [n.id]).pipe(map(() => n))),
      );
  }

  /** The number that were unread. */
  markAllRead(user: IUserType): Observable<number> {
    const unread = { userId: user.id, read: false };
    return this.notifications.find(unread).pipe(
      switchMap((rows) =>
        this.notifications.updateMany(unread, { read: true }).pipe(
          switchMap((count) =>
            this.read(
              user,
              rows.map((n) => n.id),
            ).pipe(map(() => count)),
          ),
        ),
      ),
    );
  }

  /** "These were read" to every device of the person (the count changed). */
  private read(user: IUserType, ids: string[]): Observable<void> {
    return this.changes.tell([user.id], {
      kind: 'Notification',
      action: 'UPDATED',
      ids,
    });
  }
}
