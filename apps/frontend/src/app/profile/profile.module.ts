import './components/profile-page/profile-page.component';

import { Module } from '@rxdi/core';
import { RouterModule } from '@rxdi/router';

/** The profile feature (lazy, from app.module): the person's own notifications. */
@Module({
  imports: [RouterModule.forChild([{ path: '/', component: 'profile-page' }])],
})
export class ProfileModule {}
