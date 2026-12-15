import {
  Boom,
  Controller,
  GraphQLNonNull,
  PubSubService,
  Subscribe,
  Subscription,
  Type,
} from '@gapi/core';
import type { Change, GraphqlContext } from '@starter/server';
import { changesChannel, ChangeType } from '@starter/server';
import { message } from '@starter/shared';

/**
 * Live changes: "this changed, by id" for everything the signed-in person
 * sees (`LiveChanges.tell` in the app that changed it). The browser drops
 * those things from its cache; the page on screen reads them again.
 *
 * The channel comes from the VERIFIED user of the socket - never an argument.
 */
@Controller()
export class ChangesSubscription {
  constructor(private pubsub: PubSubService) {}

  @Type(new GraphQLNonNull(ChangeType))
  @Subscribe(
    (self: ChangesSubscription, _args: unknown, context: GraphqlContext) => {
      const user = context?.user;
      if (!user || (user.type !== 'USER' && user.type !== 'ADMIN')) {
        throw Boom.unauthorized(message(user?.lang ?? 'en', 'error.sign-in'));
      }
      return self.pubsub.asyncIterator(changesChannel(user.id));
    },
  )
  @Subscription(
    {},
    {
      description:
        'Something the signed-in person sees changed (kind, action, ids) - read it again',
    },
  )
  changed(event: Change) {
    return event;
  }
}
