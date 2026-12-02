/**
 * The audit trail's vocabulary: every change a person makes is recorded as
 * ONE of these codes (+ who, when, what). The API writes them
 * (`AuditLog.record`), the interface translates them (`activity.<CODE>`),
 * and a spec checks that every mutation of the API either records one or
 * says why it does not (apps/api/src/app/auth/permissions/audit.ts).
 *
 * A new domain adds its codes here - the type then refuses a mutation that
 * names an unknown one.
 */
export const ACTIVITY_ACTIONS = [
  'TODO_CREATED',
  'TODO_UPDATED',
  'TODO_DONE',
  'TODO_REOPENED',
  'TODO_DELETED',
  'ANNOUNCEMENT_SENT',
] as const;

export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];
