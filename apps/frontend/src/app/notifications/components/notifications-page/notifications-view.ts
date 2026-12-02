import type { INotification } from '@introspection/index';

/** The tabs of the inbox. */
export const INBOX_TABS = ['ALL', 'UNREAD'] as const;
export type InboxTab = (typeof INBOX_TABS)[number];

/** The notifications of one day (`YYYY-MM-DD`), in the order they came. */
export interface InboxDay {
  day: string;
  items: INotification[];
}

/** What a tab shows. */
export const notificationsOfTab = (
  notifications: INotification[],
  tab: InboxTab,
): INotification[] =>
  tab === 'UNREAD' ? notifications.filter((n) => !n.read) : notifications;

/**
 * The list cut into days. The order of the list is kept (the store holds it
 * newest first), so a day appears where its first notification is.
 */
export function groupByDay(notifications: INotification[]): InboxDay[] {
  const days: InboxDay[] = [];
  for (const n of notifications) {
    const day = n.createdAt.slice(0, 10);
    const last = days[days.length - 1];
    if (last?.day === day) last.items.push(n);
    else days.push({ day, items: [n] });
  }
  return days;
}
