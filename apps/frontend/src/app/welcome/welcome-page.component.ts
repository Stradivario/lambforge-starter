import { Component, html, LitElement } from '@rxdi/lit-html';

import { requestLang, translate } from '@core/i18n';
import { PATHS } from '@core/navigation';

/**
 * Route "/welcome": a public page - the place for what a visitor reads
 * before signing in (a landing page). The app shell without `protected`:
 * no sign-in card, the language switch in the header
 * (lazy: `action: () => import(...)` in app.module.ts).
 */
@Component({
  selector: 'welcome-page',
  template: () => {
    const t = translate(requestLang());
    return html`<app-shell>
      <section class="card" data-testid="welcome" style="max-width:640px">
        <h1>${t('welcome.title')}</h1>
        <p class="lead">${t('welcome.lead')}</p>
        <a class="btn primary" href=${PATHS.todos} data-testid="welcome-open"
          >${t('welcome.open')}</a
        >
      </section>
    </app-shell>`;
  },
})
export class WelcomePageComponent extends LitElement {}
