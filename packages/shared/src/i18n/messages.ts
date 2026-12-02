import { Dictionary, translator } from './translate';

/**
 * Everything the API says to a person: refusals (the GraphQL error message),
 * notification texts and e-mail lines. Keyed, in both languages - the API
 * picks the caller's language (`context.lang`), the frontend renders stored
 * notifications with the same keys. A new sentence = a key in BOTH maps (the
 * type refuses a missing one).
 */
const en = {
  // --- access ---
  'error.sign-in': 'Sign in required',
  'error.not-allowed': 'Not allowed',
  'error.subscriptions-only': 'Subscriptions only',
  'error.admin-only': 'Only a platform admin can do this.',
  'error.people-only':
    'People only: do this in the app. An AI assistant can not.',
  'error.not-found': '{thing} was not found - it may have been removed.',
  // --- notifications ---
  'error.push.subscription':
    'This browser sent an invalid push subscription - try again.',
  // --- things (for `error.not-found`) ---
  'thing.todo': 'The todo',
  'thing.user': 'The person',
  'thing.notification': 'The notification',
  'thing.notification-event': 'The notification event',
  // --- notifications: title / body per type ---
  'notification.TODOS_DUE.title': '{count} todos are due',
  'notification.TODOS_DUE.body':
    '{count} of your todos are due soon or overdue. The nearest: {subject}{dueText}.',
  'notification.ANNOUNCEMENT.title': '{subject}',
  'notification.ANNOUNCEMENT.body': '{body}',
  'notification.TEST.title': 'Notifications work',
  'notification.TEST.body':
    'This is the test you asked for - this device will be told when something needs you.',
  'notification.part.amount': ' - {amount}',
  'notification.part.due': ', due {date}',
  'mail.footer': 'Open {app}: {url}',
} as const;

export type MessageKey = keyof typeof en;

const bg: Record<MessageKey, string> = {
  'error.sign-in': 'Необходим е вход в системата',
  'error.not-allowed': 'Не е позволено',
  'error.subscriptions-only': 'Само абонаменти',
  'error.admin-only': 'Само администратор на платформата може да направи това.',
  'error.people-only':
    'Само за хора: направете го в приложението. AI асистент не може.',
  'error.not-found': '{thing} не е намерен(а) - може да е премахнат(а).',
  'error.push.subscription':
    'Браузърът изпрати невалиден абонамент за известия - опитайте отново.',
  'thing.todo': 'Задачата',
  'thing.user': 'Човекът',
  'thing.notification': 'Известието',
  'thing.notification-event': 'Събитието за известяване',
  'notification.TODOS_DUE.title': '{count} задачи са със срок',
  'notification.TODOS_DUE.body':
    '{count} от задачите ви наближават срока си или са просрочени. Най-близката: {subject}{dueText}.',
  'notification.ANNOUNCEMENT.title': '{subject}',
  'notification.ANNOUNCEMENT.body': '{body}',
  'notification.TEST.title': 'Известията работят',
  'notification.TEST.body':
    'Това е пробата, която поискахте - това устройство ще бъде известявано, когато нещо ви чака.',
  'notification.part.amount': ' - {amount}',
  'notification.part.due': ', срок {date}',
  'mail.footer': 'Отворете {app}: {url}',
};

export const MESSAGES: Dictionary<MessageKey> = { en, bg };

/** `message('bg', 'error.not-found', { thing })`. */
export const message = translator(MESSAGES);

/** A refusal a rule returns: the API turns it into the error message. */
export interface Problem {
  key: MessageKey;
  params?: Record<string, string | number>;
}
