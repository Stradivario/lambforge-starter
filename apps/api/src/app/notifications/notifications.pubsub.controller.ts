import {
  Boom,
  Controller,
  GraphQLNonNull,
  PubSubService,
  Subscribe,
  Subscription,
  Type,
} from '@gapi/core';
import type { INotification } from '@starter/shared';
import { message } from '@starter/shared';

import type { GraphqlContext } from '@app/app.context';
import { notificationsChannel } from '@notifier';

import { NotificationType } from './notifications.types';

/**
 * Live notifications. Deployed, served by the public `subscriptions` lambda
 * (lambforge.yaml API_MODE=subscriptions); locally by the same process.
 *
 * `@Subscribe` runs ONCE, when a client subscribes, with the socket's
 * context (auth/subscription-auth.ts): it picks the channel from the
 * VERIFIED user - never from an argument - and refuses a guest.
 */
@Controller()
export class NotificationsPubSubController {
  constructor(private pubsub: PubSubService) {}

  @Type(new GraphQLNonNull(NotificationType))
  @Subscribe(
    (
      self: NotificationsPubSubController,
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
