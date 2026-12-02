import type { INotification } from '../../../src/app/@introspection';
import type { Resolver } from '../graphql-mock';

/** The `notifications` subgraph, mocked: one resolver per root field. */
export const notificationsResolvers: Record<string, Resolver> = {
  notifications: ({ unreadOnly }, state) => ({
    __typename: 'NotificationPage',
    unread: state.notifications.filter((n) => !n.read).length,
    items: state.notifications.filter((n) => !unreadOnly || !n.read),
  }),
  markNotificationRead: ({ id }, state) => {
    const found = state.notifications.find((n) => n.id === id)!;
    found.read = true;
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
    return device;
  },
  deletePushSubscription: ({ id }, state) => {
    state.notificationSettings.devices =
      state.notificationSettings.devices.filter((d) => d.id !== id);
    return true;
  },
  sendTestNotification: () => true,
  markAllNotificationsRead: (_args, state) => {
    const unread = state.notifications.filter((n) => !n.read);
    unread.forEach((n) => (n.read = true));
    return unread.length;
  },
};

/** A `NotificationReceived` payload, as the API pushes it. */
export const notificationEvent = (n: INotification): object => ({
  notificationReceived: n,
});
