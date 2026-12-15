import { GUEST } from './guest';
import type { RolePermissions } from './index';

const query = { query: { enabled: true } };
const mutation = { mutation: { enabled: true } };
const subscription = { subscription: { enabled: true } };

/**
 * USER: a signed-in account. This map only says "a signed-in person may call
 * it". WHOSE data it is, is the service's business: every query carries the
 * owner (`userId: user.id`), so another person's record answers "not
 * found". A multi-tenant app adds the membership check there (skill
 * `multi-tenancy`).
 */
export const USER: RolePermissions = {
  ...GUEST,
  // --- account ---
  me: query,
  viewer: query,
  form: query,
  activity: query,
  // --- todos ---
  todos: query,
  todo: query,
  createTodo: mutation,
  updateTodo: mutation,
  setTodoDone: mutation,
  deleteTodo: mutation,
  // --- notifications ---
  notifications: query,
  markNotificationRead: mutation,
  markAllNotificationsRead: mutation,
  notificationSettings: query,
  saveNotificationPreferences: mutation,
  savePushSubscription: mutation,
  deletePushSubscription: mutation,
  sendTestNotification: mutation,
  // each socket gets only its own user's channel
  notificationReceived: subscription,
  // "this changed, by id": each socket only its own user's channel
  changed: subscription,
};
