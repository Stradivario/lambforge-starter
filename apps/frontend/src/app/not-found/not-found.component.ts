import { Component, css, html, LitElement } from '@rxdi/lit-html';

import { theme } from '@shared/styles';

/** Any unknown path (lazy: `action: () => import(...)` in app.module.ts). */
@Component({
  selector: 'not-found-page',
  styles: [
    theme,
    css`
      h1 {
        margin: 0 0 8px;
      }
    `,
  ],
  template: () =>
    html`<app-shell>
      <section class="card" data-testid="not-found">
        <h1>Page not found</h1>
        <p class="muted">There is nothing at this address.</p>
        <a class="btn" href="/">Back to the start</a>
      </section>
    </app-shell>`,
})
export class NotFoundComponent extends LitElement {}
