import {
  Boom,
  Controller,
  GraphQLNonNull,
  PubSubService,
  Subscribe,
  Subscription,
  Type,
} from '@gapi/core';
import type { INoteEvent } from '@starter/shared';

import type { GraphqlContext } from '@app/app.context';

import { noteEventsChannel } from './notes.events';
import { NoteEventType } from './notes.types';

/**
 * Subscriptions of the notes feature. Deployed, they are served by the
 * public `api-subscriptions` lambda (lambforge.yaml API_MODE=subscriptions);
 * locally by the same process as the queries.
 *
 * `@Subscribe` runs ONCE, when a client subscribes, with the socket's
 * context (auth/subscription-auth.ts): it picks the channel from the VERIFIED
 * user - never from an argument - and refuses a guest. The method below runs
 * for every event and shapes the payload.
 */
@Controller()
export class NotesPubSubController {
  constructor(private pubsub: PubSubService) {}

  @Type(new GraphQLNonNull(NoteEventType))
  @Subscribe(
    (self: NotesPubSubController, _args: unknown, context: GraphqlContext) => {
      const user = context?.user;
      if (!user || user.type === 'GUEST') {
        throw Boom.unauthorized('Sign in required');
      }
      return self.pubsub.asyncIterator(noteEventsChannel(user.id));
    },
  )
  @Subscription(
    {},
    {
      description:
        "Live changes of the signed-in user's notes (created, deleted) - from any of their devices",
    },
  )
  noteEvents(event: INoteEvent) {
    return event;
  }
}
