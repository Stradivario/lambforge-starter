import type { RolePermissions } from './index';

const query = { query: { enabled: true } };

/**
 * GUEST: everyone, signed in or not. Only what an anonymous caller needs:
 * the runtime's health check, the gateway's schema probe and "who am I".
 */
export const GUEST: RolePermissions = {
  status: query,
  _service: query,
  viewer: query,
};
