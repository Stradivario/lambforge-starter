import './components/todos-page/todos-page.component';

import { Module } from '@rxdi/core';
import { RouterModule } from '@rxdi/router';

/** The todos feature (lazy, from app.module). One child route per page. */
@Module({
  imports: [RouterModule.forChild([{ path: '/', component: 'todos-page' }])],
})
export class TodosModule {}
