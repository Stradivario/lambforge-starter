import type { RolePermissions } from './index';
import { USER } from './user';

/**
 * ADMIN: an account whose verified email is in PLATFORM_ADMIN_EMAIL.
 * Admin-only resolvers are added here (and nowhere below).
 */
export const ADMIN: RolePermissions = {
  ...USER,
};
