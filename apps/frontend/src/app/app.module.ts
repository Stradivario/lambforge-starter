import { Module } from '@rxdi/core';
import { RouterModule } from '@rxdi/router';

import { AdminGuard, PATHS, SignedInGuard } from '@core/navigation';

import { AppComponent } from './app.component';
import { CoreModule } from './core/core.module';
import { SharedModule } from './shared/shared.module';

/**
 * THE route table (@rxdi/router). A feature = a route folder, lazy:
 * `children: () => import()` for a feature module with its own
 * `RouterModule.forChild`, `action: () => import()` for one component.
 *
 * Paths come from `PATHS` (core/navigation - the sidebar reads the same
 * list), and a page that needs a person says so HERE with a guard:
 * `SignedInGuard` (anyone signed in) or a role's (`AdminGuard`). The guard
 * opens the page only once the app knows who is here (the token is ready)
 * and sends a guest to `/sign-in?next=...` - so a page's effects never wait
 * for the token themselves. Public pages (welcome, sign-in) have none.
 *
 * A new route: `PAGES` / `PATHS` in core/navigation, a line here, and the
 * folder in `features` of eslint.config.mjs.
 */
@Module({
  imports: [
    CoreModule,
    SharedModule,
    RouterModule.forRoot(
      [
        {
          path: PATHS.todos,
          children: () => import('./todos/todos.module'),
          canActivate: SignedInGuard,
        },
        {
          path: PATHS.notifications,
          children: () => import('./notifications/notifications.module'),
          canActivate: SignedInGuard,
        },
        {
          path: PATHS.admin,
          children: () => import('./admin/admin.module'),
          canActivate: AdminGuard,
        },
        {
          path: PATHS.profile,
          children: () => import('./profile/profile.module'),
          canActivate: SignedInGuard,
        },
        {
          path: PATHS.signIn,
          component: 'sign-in-page',
          action: () => import('./sign-in/sign-in-page.component'),
        },
        {
          path: PATHS.welcome,
          component: 'welcome-page',
          action: () => import('./welcome/welcome-page.component'),
        },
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
