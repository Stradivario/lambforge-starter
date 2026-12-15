import type { InMemoryCache } from '@rxdi/graphql-client';

import type { IChange } from '@introspection/index';

/**
 * What a page shows of each kind, beyond the thing itself: the Query fields
 * that list or sum it. A change of that kind forgets them too, so a page
 * that shows them reads them again (a new todo joins `todos`, a new audit
 * line joins `activity`).
 *
 * Kind = the GraphQL type's name, as the API publishes it
 * (`LiveChanges.tell`). A kind missing here forgets only its own objects
 * (`Todo:<id>`) - enough for an update shown by id, never for a new one in
 * a list. A new kind = the service tells + its line here + the e2e mock
 * calls `state.changed(...)` (skill `subscriptions`).
 */
export const LIVE_FIELDS: Readonly<Record<string, readonly string[]>> = {
  // every audit entry: the person's own activity (AuditLog)
  Activity: ['activity'],
  // the example domain (apps/todos)
  Todo: ['todos'],
  // read in the inbox / bell: the unread count changed (apps/notifications)
  Notification: ['notifications'],
  // a preference or a device (apps/notifications; no id: the person's)
  NotificationSettings: ['notificationSettings'],
};

/**
 * Apply one live change to the cache: forget what the changed objects said
 * (a deleted one: the object), and the fields that show their kind.
 * Nothing is fetched here - the queries on
 * screen (`ApiProvider.watch`) notice the hole and read it again; the
 * others read it when their page opens.
 */
export function forgetChange(
  cache: InMemoryCache,
  change: Pick<IChange, 'kind' | 'action' | 'ids'>,
  fields: Readonly<Record<string, readonly string[]>> = LIVE_FIELDS,
): void {
  for (const id of change.ids) {
    const ref = cache.identify({ __typename: change.kind, id });
    if (!ref) continue;
    if (change.action === 'DELETED') {
      // gone: the lists that held it drop it
      cache.evict({ id: ref });
    } else {
      // changed: keep the object (the lists still point to it), forget
      // what it said - every query that shows it reads it again
      cache.modify({
        id: ref,
        fields: (value, { DELETE, fieldName }) =>
          fieldName === '__typename' || fieldName === 'id' ? value : DELETE,
      });
    }
  }
  for (const fieldName of fields[change.kind] ?? []) {
    cache.evict({ id: 'ROOT_QUERY', fieldName });
  }
  cache.gc();
}
