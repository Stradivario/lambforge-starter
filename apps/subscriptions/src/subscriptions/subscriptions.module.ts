import { Module } from '@gapi/core';

import { NotificationsSubscription } from './notifications.subscription';
import { TodosSubscription } from './todos.subscription';

/**
 * The ONLY @Subscription resolvers of the API. Every other app publishes to
 * NATS (a subject per person); these pick the subject from the socket's
 * verified user and deliver.
 */
@Module({
  controllers: [NotificationsSubscription, TodosSubscription],
})
export class SubscriptionsModule {}
