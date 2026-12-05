import { GUEST } from './guest';
import type { RolePermissions } from './index';

/**
 * SYSTEM: a lambda of ours proving itself with the service key (the
 * `x-service-key` the gateway turns into `{ system: true }`), never a
 * person. Empty in the starter: a webhook or upload lambda that reports
 * through the gateway gets exactly its mutations here (skill
 * `plain-lambda-function`). The scheduler is NOT a SYSTEM caller: it asks
 * its daily jobs over NATS (apps/todos, todos.jobs.responder.ts).
 */
export const SYSTEM: RolePermissions = {
  ...GUEST,
};
