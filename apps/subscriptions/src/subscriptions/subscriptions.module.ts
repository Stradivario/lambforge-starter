import { Module } from '@gapi/core';

import { ChangesSubscription } from './changes.subscription';
import { NotificationsSubscription } from './notifications.subscription';

/**
 * The ONLY @Subscription resolvers of the API. Every other app publishes to
 * NATS (a subject per person); these pick the subject from the socket's
 * verified user and deliver.
 */
@Module({
  controllers: [ChangesSubscription, NotificationsSubscription],
})
export class SubscriptionsModule {}
