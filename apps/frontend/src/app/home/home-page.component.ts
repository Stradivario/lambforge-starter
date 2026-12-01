import { Component } from '@rhtml/component';
import { css, html, LitElement } from '@rxdi/lit-html';
import { of } from 'rxjs';

import { theme } from '@shared/styles';

import { ENVIRONMENT } from '../environment';

/**
 * Route "/": the public landing page. Replace it with your app's home - it
 * shows the frame (`<app-shell>`) and a link into the first feature.
 */
@Component({
  Settings: {
    selector: 'home-page',
    styles: [
      theme,
      css`
        h1 {
          margin: 0 0 8px;
          font-size: clamp(26px, 5vw, 38px);
          line-height: 1.15;
        }
        .lead {
          margin: 0 0 22px;
          font-size: 17px;
        }
        ul {
          margin: 22px 0 0;
          padding-left: 20px;
          display: grid;
          gap: 6px;
        }
      `,
    ],
  },
  State: () => of({}),
  Render: () => () =>
    html`<app-shell>
      <section class="card" data-testid="home">
        <h1>${ENVIRONMENT.APP_NAME}</h1>
        <p class="lead muted">
          A GraphQL API behind a federation gateway, a web-component frontend,
          tests and deploys - ready to become your app.
        </p>
        <a class="btn primary" href="/notes" data-testid="open-notes"
          >Open the notes example</a
        >
        <ul class="muted">
          <li>Sign in with a Google or email account.</li>
          <li>Notes are private to the account that wrote them.</li>
          <li>Start your own feature by copying <code>notes</code>.</li>
        </ul>
      </section>
    </app-shell>`,
})
export class HomePageComponent extends LitElement {}
