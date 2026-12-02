import { GUEST } from './guest';
import type { RolePermissions } from './index';

/**
 * SYSTEM: the scheduler lambda (a verified service key, never a person).
 * It may run the daily jobs and nothing else - no person's data.
 */
export const SYSTEM: RolePermissions = {
  ...GUEST,
  runDailyJobs: { mutation: { enabled: true } },
};
