import type { RolePermissions } from './index';
import { USER } from './user';

const query = { query: { enabled: true } };
const mutation = { mutation: { enabled: true } };

/**
 * ADMIN: an account whose verified email is in PLATFORM_ADMIN_EMAIL.
 * Admin-only resolvers are added here (and nowhere below).
 */
export const ADMIN: RolePermissions = {
  ...USER,
  // --- the admin panel (served with `account`) ---
  adminOverview: query,
  adminUsers: query,
  adminNotificationEvents: query,
  adminActivity: query,
  adminRedeliverNotification: mutation,
  adminAnnounce: mutation,
};
