import { Inject, Injectable } from '@gapi/core';
import type { NotificationRecord } from '@starter/server';
import type { IUserType } from '@starter/server';
import { notFound } from '@starter/server';
import { Stores } from '@starter/server';
import type { INotification, INotificationPage } from '@starter/shared';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

const sent = ({ userId: _userId, ...n }: NotificationRecord): INotification =>
  n;

/**
 * The inbox of ONE user. Everything is scoped
 * by `userId` from the verified caller - the rows are written by the
 * notifier layer (every domain tells people through it).
 */
@Injectable()
export class NotificationsService {
  constructor(@Inject(Stores) private stores: Stores) {}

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
      );
  }

  /** The number that were unread. */
  markAllRead(user: IUserType): Observable<number> {
    return this.notifications.updateMany(
      { userId: user.id, read: false },
      { read: true },
    );
  }
}
