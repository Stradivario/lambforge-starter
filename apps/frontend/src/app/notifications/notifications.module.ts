import './components/notifications-page/notifications-page.component';

import { Module } from '@rxdi/core';
import { RouterModule } from '@rxdi/router';

/** The notifications feature (lazy, from app.module). One child route per page. */
@Module({
  imports: [
    RouterModule.forChild([{ path: '/', component: 'notifications-page' }]),
  ],
})
export class NotificationsModule {}
