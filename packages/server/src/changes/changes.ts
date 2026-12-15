import {
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
  Injectable,
  PubSubService,
} from '@gapi/core';
import { defer, Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

/**
 * Live changes: "this changed, by id" - never the data itself. A service
 * that changed something tells everyone who sees it; their browsers drop
 * those things from the Apollo cache, and a page that shows them reads them
 * again through its own query (with its own permission checks). One small
 * event per person, whatever the size of the thing.
 *
 *   kind    the GraphQL type's name (`__typename`): `Todo`, `Activity`
 *   action  CREATED (lists that hold the kind are read again),
 *           UPDATED / DELETED (those ids are read again / dropped)
 *   ids     the ids of the things
 */
export type ChangeAction = 'CREATED' | 'UPDATED' | 'DELETED';

export interface Change {
  kind: string;
  action: ChangeAction;
  ids: string[];
}

export const ChangeType = new GraphQLObjectType({
  name: 'Change',
  description:
    'Something the signed-in person sees changed: read it again by id',
  fields: {
    kind: {
      type: new GraphQLNonNull(GraphQLString),
      description: 'The GraphQL type that changed (`__typename`)',
    },
    action: {
      type: new GraphQLNonNull(GraphQLString),
      description: 'CREATED, UPDATED or DELETED',
    },
    ids: {
      type: new GraphQLNonNull(
        new GraphQLList(new GraphQLNonNull(GraphQLString)),
      ),
      description: 'The ids of what changed',
    },
  },
});

/** The live channel of ONE person's changes (all their devices listen). */
export const changesChannel = (userId: string) =>
  `changes.${userId.replace(/[^A-Za-z0-9_-]/g, '_')}`;

@Injectable()
export class LiveChanges {
  constructor(private pubsub: PubSubService) {}

  /**
   * Tell these people (the one who did it too: their other tabs and the
   * page they are on). The change is already saved: a failed publish is
   * logged, never an error.
   */
  tell(
    userIds: ReadonlyArray<string | null | undefined>,
    change: Change,
  ): Observable<void> {
    const people = [...new Set(userIds.filter((id): id is string => !!id))];
    if (!people.length || !change.ids.length) return of(undefined);
    return defer(() =>
      Promise.all(
        people.map((id) => this.pubsub.publish(changesChannel(id), change)),
      ),
    ).pipe(
      map(() => undefined),
      catchError((e: Error) => {
        console.error('[changes] not published:', e.message);
        return of(undefined);
      }),
    );
  }
}
