import { Module } from '@gapi/core';

import { NotificationSettingsService } from './notification-settings.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsPubSubController } from './notifications.pubsub.controller';
import { NotificationsService } from './notifications.service';

/**
 * The `notifications` domain - served by the private `api` lambda (the
 * inbox, the settings) and, from the same code, by the public WebSocket
 * lambda (`subscriptions`: the live stream). It reads the `notifications`
 * collection the notifier layer writes.
 */
@Module({
  controllers: [NotificationsController, NotificationsPubSubController],
  providers: [NotificationsService, NotificationSettingsService],
})
export class NotificationsModule {}
