import { Component, html } from '@rxdi/lit-html';

/**
 * The root element: only the router outlet. Pages bring their own frame
 * (`<app-shell>`, shared/components/app-shell).
 */
@Component({
  selector: 'app-component',
  template() {
    return html`<router-outlet></router-outlet>`;
  },
  container: document.body,
})
export class AppComponent extends HTMLElement {}
