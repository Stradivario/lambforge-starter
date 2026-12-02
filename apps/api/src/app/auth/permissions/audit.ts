import type { ActivityAction } from '@starter/shared';

/**
 * Every mutation of the API and what it leaves in the audit trail - the
 * answer to "who changed this, and when?" must never be "we don't know".
 * A mutation records the listed action(s) through `AuditLog`; one that
 * does not says why. `audit.spec.ts` fails when a mutation is missing here,
 * so a new mutation can not ship without deciding.
 */
export const MUTATION_AUDIT: Record<
  string,
  readonly ActivityAction[] | { none: string }
> = {
  // the todos (the example domain)
  createTodo: ['TODO_CREATED'],
  updateTodo: ['TODO_UPDATED'],
  setTodoDone: ['TODO_DONE', 'TODO_REOPENED'],
  deleteTodo: ['TODO_DELETED'],
  // the platform admin
  adminAnnounce: ['ANNOUNCEMENT_SENT'],
  // not a person's change of their data
  runDailyJobs: {
    none: 'the scheduler: reminders are notifications, the outbox keeps its own record',
  },
  markNotificationRead: { none: "the reader's own inbox" },
  markAllNotificationsRead: { none: "the reader's own inbox" },
  saveNotificationPreferences: {
    none: "the person's own settings, not app data",
  },
  savePushSubscription: { none: "the person's own device" },
  deletePushSubscription: { none: "the person's own device" },
  sendTestNotification: { none: 'a test to oneself' },
  adminRedeliverNotification: {
    none: 'a platform operation on the outbox; the event keeps its attempts',
  },
};
