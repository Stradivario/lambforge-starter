import './components/notes-page/notes-page.component';

import { Module } from '@rxdi/core';
import { RouterModule } from '@rxdi/router';

/**
 * The notes feature (lazy, from app.module `/notes`). One child route per
 * page; a feature with several pages gives them a shell component with
 * `children: [...]`.
 */
@Module({
  imports: [RouterModule.forChild([{ path: '/', component: 'notes-page' }])],
})
export class NotesModule {}
