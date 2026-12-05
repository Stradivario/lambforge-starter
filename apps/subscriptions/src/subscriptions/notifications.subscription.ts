import {
  Boom,
  Controller,
  GraphQLNonNull,
  PubSubService,
  Subscribe,
  Subscription,
  Type,
} from '@gapi/core';
import type { GraphqlContext } from '@starter/server';
import { notificationsChannel, NotificationType } from '@starter/server';
import type { INotification } from '@starter/shared';
import { message } from '@starter/shared';

/**
 * Live notifications. Deployed, served by the public `subscriptions` lambda
 * (apps/subscriptions); locally by apps/api, the one process.
 *
 * `@Subscribe` runs ONCE, when a client subscribes, with the socket's
 * context (auth/subscription-auth.ts): it picks the channel from the
 * VERIFIED user - never from an argument - and refuses a guest.
 */
@Controller()
export class NotificationsSubscription {
  constructor(private pubsub: PubSubService) {}

  @Type(new GraphQLNonNull(NotificationType))
  @Subscribe(
    (
      self: NotificationsSubscription,
      _args: unknown,
      context: GraphqlContext,
    ) => {
      const user = context?.user;
      if (!user || (user.type !== 'USER' && user.type !== 'ADMIN')) {
        throw Boom.unauthorized(message(user?.lang ?? 'en', 'error.sign-in'));
      }
      return self.pubsub.asyncIterator(notificationsChannel(user.id));
    },
  )
  @Subscription(
    {},
    {
      description:
        'Every new notification of the signed-in user, the moment it happens',
    },
  )
  notificationReceived(event: INotification) {
    return event;
  }
}
