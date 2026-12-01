import { Module } from '@rxdi/core';
import { RouterModule } from '@rxdi/router';

import { AppComponent } from './app.component';
import { CoreModule } from './core/core.module';
import { HomePageComponent } from './home';
import { SharedModule } from './shared/shared.module';

/**
 * Routes. A feature = a route folder (`home/`, `notes/`): the first page is
 * in the main bundle, everything else is lazy (`children: () => import()`
 * for a feature module, `action: () => import()` for one component).
 * A new route folder is also added to `features` in eslint.config.mjs.
 */
@Module({
  imports: [
    CoreModule,
    SharedModule,
    RouterModule.forRoot(
      [
        { path: '/', component: HomePageComponent },
        { path: '/notes', children: () => import('./notes/notes.module') },
        {
          path: '(.*)',
          component: 'not-found-page',
          action: () => import('./not-found/not-found.component'),
        },
      ],
      { log: false },
    ),
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}
