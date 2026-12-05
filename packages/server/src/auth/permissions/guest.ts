import type { RolePermissions } from './index';

const query = { query: { enabled: true } };

/**
 * GUEST: everyone, signed in or not. Only what an anonymous caller needs:
 * the runtime's health check, a federation gateway's schema probe (`_service`) and "who am I".
 */
export const GUEST: RolePermissions = {
  status: query,
  _service: query,
  viewer: query,
};
