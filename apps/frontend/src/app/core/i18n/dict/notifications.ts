/** Texts of the `notifications` feature. `bg` is typed by `en`. */
const en = {
  'notifications.title': 'Notifications',
  'notifications.lead': 'Everything the app told you, the newest first.',
  'notifications.tab.ALL': 'All',
  'notifications.tab.UNREAD': 'Unread',
  'notifications.unread': '{count} unread',
  'notifications.mark-all': 'Mark all as read',
  'notifications.empty': 'No notifications yet.',
  'notifications.empty.UNREAD': 'You have read everything.',
  'notifications.new': 'New',
} as const;

const bg: Record<keyof typeof en, string> = {
  'notifications.title': 'Известия',
  'notifications.lead':
    'Всичко, което се е случило около вашите фирми - най-новите са първи.',
  'notifications.tab.ALL': 'Всички',
  'notifications.tab.UNREAD': 'Непрочетени',
  'notifications.unread': '{count} непрочетени',
  'notifications.mark-all': 'Маркирай всички като прочетени',
  'notifications.empty': 'Все още няма известия.',
  'notifications.empty.UNREAD': 'Прочели сте всичко.',
  'notifications.new': 'Ново',
};

export const notifications = { en, bg };
