import { message, MessageKey } from './messages';
import { formatDate, formatMoney, Lang } from './translate';

/** Every kind of notification the product sends. */
export const NOTIFICATION_TYPES = [
  /** The daily job: the person's open todos that are due soon or overdue. */
  'TODOS_DUE',
  /** A platform admin's message to everyone or to one person. */
  'ANNOUNCEMENT',
  /** "Send a test" on the profile page: the whole pipeline, to oneself. */
  'TEST',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/**
 * The facts of a notification, as stored: no sentence is saved, so the same
 * notification reads in either language (the inbox renders it in the
 * reader's language, an e-mail and a push in the event's `language`).
 */
export interface NotificationFacts {
  type: string;
  /** Who did it (a display name). */
  actor?: string | null;
  /** What it is about: a todo title, an announcement title. */
  subject?: string | null;
  amount?: number | null;
  dueDate?: string | null;
  count?: number | null;
  /** Free text a PERSON wrote (an announcement) - shown as is. */
  detail?: string | null;
}

export interface NotificationText {
  title: string;
  body: string;
}

export function notificationText(
  lang: Lang,
  n: NotificationFacts,
): NotificationText {
  const params = {
    actor: n.actor ?? '',
    subject: n.subject ?? '',
    count: n.count ?? 0,
    body: n.detail ?? '',
    amountText:
      n.amount === null || n.amount === undefined
        ? ''
        : message(lang, 'notification.part.amount', {
            amount: formatMoney(lang, n.amount),
          }),
    dueText: n.dueDate
      ? message(lang, 'notification.part.due', { date: formatDate(n.dueDate) })
      : '',
  };
  const known = (NOTIFICATION_TYPES as readonly string[]).includes(n.type);
  if (!known) return { title: n.subject ?? n.type, body: '' };
  return {
    title: message(lang, `notification.${n.type}.title` as MessageKey, params),
    body: message(lang, `notification.${n.type}.body` as MessageKey, params),
  };
}
