import type { NotificationType } from '../i18n/notifications';

/**
 * The notification pipeline's contract - one place every domain sends
 * through (the API's notifier layer) and both interfaces read:
 *
 *   a service -> Notifier.send(notice)
 *     -> a NotificationEvent row (the outbox: nothing is lost if a lambda
 *        restarts) + a nudge on NOTIFICATION_EVENTS_SUBJECT (NATS)
 *     -> the dispatcher (the process serving the `notifications` domain:
 *        lambda `api`; locally the same process)
 *        claims it and delivers, per recipient and their preferences:
 *          the bell   - always (the inbox keeps everything)
 *          e-mail     - when the notice asks for it and the category allows
 *          push       - to every device the person allowed, if the category allows
 */
export const NOTIFICATION_EVENTS_SUBJECT = 'app.notification-events';

/** What a person can switch on or off, per channel. */
export const NOTIFICATION_CATEGORIES = [
  'TODOS',
  'ANNOUNCEMENTS',
  'SYSTEM',
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

/** The channels a person controls (the bell is always on). */
export const NOTIFICATION_CHANNELS = ['EMAIL', 'PUSH'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const CATEGORY_OF: Record<NotificationType, NotificationCategory> = {
  TODOS_DUE: 'TODOS',
  ANNOUNCEMENT: 'ANNOUNCEMENTS',
  TEST: 'SYSTEM',
};

export const categoryOf = (type: string): NotificationCategory =>
  CATEGORY_OF[type as NotificationType] ?? 'SYSTEM';

/** One category's switches. Missing = on (a new category reaches people). */
export interface NotificationPreference {
  category: NotificationCategory;
  email: boolean;
  push: boolean;
}

export const defaultPreferences = (): NotificationPreference[] =>
  NOTIFICATION_CATEGORIES.map((category) => ({
    category,
    email: true,
    push: true,
  }));

/** Every category, the stored switches over the defaults. */
export const withDefaults = (
  saved: readonly Partial<NotificationPreference>[] | null | undefined,
): NotificationPreference[] =>
  defaultPreferences().map((d) => {
    const s = (saved ?? []).find((p) => p.category === d.category);
    return {
      category: d.category,
      email: s?.email ?? d.email,
      push: s?.push ?? d.push,
    };
  });

export const allows = (
  saved: readonly Partial<NotificationPreference>[] | null | undefined,
  type: string,
  channel: NotificationChannel,
): boolean => {
  const category = categoryOf(type);
  // a test is sent because the person asked for it
  if (category === 'SYSTEM') return true;
  const p = withDefaults(saved).find((x) => x.category === category)!;
  return channel === 'EMAIL' ? p.email : p.push;
};

/** What a push carries to the service worker (it shows it as is). */
export interface PushPayload {
  title: string;
  body: string;
  /** The page it opens. */
  link: string;
  /** Same tag = the newer replaces the older on the device. */
  tag: string;
  category: NotificationCategory;
}

/** "Chrome on Android" from a user agent - a device's name in the list. */
export const deviceLabel = (userAgent: string | null | undefined): string => {
  const ua = userAgent ?? '';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Browser';
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iOS'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return os ? `${browser} on ${os}` : browser;
};
