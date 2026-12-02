import './components/admin-page/admin-page.component';

import { Module } from '@rxdi/core';
import { RouterModule } from '@rxdi/router';

/** The platform admin panel (lazy, from app.module; AdminGuard). */
@Module({
  imports: [RouterModule.forChild([{ path: '/', component: 'admin-page' }])],
})
export class AdminModule {}
