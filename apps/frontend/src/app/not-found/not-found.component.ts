import { Component, DefineDependencies } from '@rhtml/component';
import { Container } from '@rxdi/core';
import { html, LitElement } from '@rxdi/lit-html';
import { map } from 'rxjs/operators';

import { AppStore } from '@core/app';
import { translate } from '@core/i18n';
import { PATHS } from '@core/navigation';
import { theme } from '@shared/styles';

/** Any unknown path (lazy: `action: () => import(...)` in app.module.ts). */
@Component({
  Settings: { selector: 'not-found-page', styles: [theme] },
  Providers: DefineDependencies(AppStore)(Container),
  State: ([app]) => app.lang$.pipe(map((lang) => ({ lang }))),
  Render: () => (s) => {
    const t = translate(s.lang);
    return html`<app-shell>
      <section
        class="card"
        data-testid="not-found"
        style="max-width:460px;margin:8vh auto 0"
      >
        <h1>${t('not-found.title')}</h1>
        <p class="muted" style="margin:6px 0 16px">${t('not-found.lead')}</p>
        <a class="btn" href=${PATHS.todos}>${t('not-found.back')}</a>
      </section>
    </app-shell>`;
  },
})
export class NotFoundComponent extends LitElement {}
