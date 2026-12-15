import type { INotification } from '../../../src/app/@introspection';
import type { Resolver } from '../graphql-mock';

/**
 * The `notifications` subgraph, mocked: one resolver per root field. A
 * mutation tells what it changed (`state.changed`), as the service does.
 */
export const notificationsResolvers: Record<string, Resolver> = {
  notifications: ({ unreadOnly }, state) => ({
    __typename: 'NotificationPage',
    unread: state.notifications.filter((n) => !n.read).length,
    items: state.notifications.filter((n) => !unreadOnly || !n.read),
  }),
  markNotificationRead: ({ id }, state) => {
    const found = state.notifications.find((n) => n.id === id)!;
    found.read = true;
    state.changed('Notification', 'UPDATED', [found.id]);
    return found;
  },
  notificationSettings: (_args, state) => state.notificationSettings,
  saveNotificationPreferences: ({ preferences }, state) => {
    state.notificationSettings = {
      ...state.notificationSettings,
      preferences: (
        preferences as { category: string; email: boolean; push: boolean }[]
      ).map((p) => ({ __typename: 'NotificationPreference', ...p })) as never,
    };
    state.changed('NotificationSettings', 'UPDATED', ['me']);
    return state.notificationSettings;
  },
  savePushSubscription: (_args, state) => {
    const device = {
      __typename: 'PushDevice' as const,
      id: 'd-here',
      label: 'Chrome on Linux',
      createdAt: '2026-12-01T10:00:00.000Z',
      lastSentAt: null,
      lastError: null,
    };
    state.notificationSettings.devices = [
      device,
      ...state.notificationSettings.devices,
    ];
    state.changed('NotificationSettings', 'UPDATED', ['me']);
    return device;
  },
  deletePushSubscription: ({ id }, state) => {
    state.notificationSettings.devices =
      state.notificationSettings.devices.filter((d) => d.id !== id);
    state.changed('NotificationSettings', 'UPDATED', ['me']);
    return true;
  },
  sendTestNotification: () => true,
  markAllNotificationsRead: (_args, state) => {
    const unread = state.notifications.filter((n) => !n.read);
    unread.forEach((n) => (n.read = true));
    state.changed(
      'Notification',
      'UPDATED',
      unread.map((n) => n.id),
    );
    return unread.length;
  },
};

/** A `NotificationReceived` payload, as the API pushes it. */
export const notificationEvent = (n: INotification): object => ({
  notificationReceived: n,
});
