import { GUEST } from './guest';
import type { RolePermissions } from './index';

const query = { query: { enabled: true } };
const mutation = { mutation: { enabled: true } };
const subscription = { subscription: { enabled: true } };

/**
 * USER: a signed-in account. Notes are scoped to their owner inside
 * NotesService (every query carries `ownerId`), so no validator is needed
 * here. A resolver that takes a tenant / company id adds one:
 *
 *   companyNotes: {
 *     query: {
 *       enabled: true,
 *       validators: [(args, context) => isMember(context.user, args.companyId)],
 *     },
 *   },
 */
export const USER: RolePermissions = {
  ...GUEST,
  notes: query,
  createNote: mutation,
  deleteNote: mutation,
  // each socket gets only its own user's channel (notes.pubsub.controller.ts)
  noteEvents: subscription,
};
