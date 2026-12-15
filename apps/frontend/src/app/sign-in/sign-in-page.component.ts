import { Inject } from '@rxdi/core';
import { Component, html, LitElement } from '@rxdi/lit-html';
import { Router } from '@rxdi/router';
import { Subscription } from 'rxjs';
import { take } from 'rxjs/operators';

import { AppStore } from '@core/app';
import { afterSignIn, queryParam } from '@core/navigation';

/**
 * Route "/sign-in?next=<address>": where a guard sends a guest (public, no
 * guard of its own; lazy: `action: () => import(...)` in app.module.ts).
 * The app shell shows the sign-in card full screen; once someone is signed
 * in - right away for a person who already is - the page goes on to
 * `next` (an in-app path only, else home).
 */
@Component({
  selector: 'sign-in-page',
  template: () => html`<app-shell protected></app-shell>`,
})
export class SignInPageComponent extends LitElement {
  @Inject(AppStore)
  private app!: AppStore;

  @Router()
  private router!: Router;

  private signedIn?: Subscription;

  connectedCallback() {
    super.connectedCallback();
    this.signedIn = this.app.user$
      .pipe(take(1))
      .subscribe(() => this.router.go(afterSignIn(queryParam('next'))));
  }

  disconnectedCallback() {
    this.signedIn?.unsubscribe();
    super.disconnectedCallback();
  }
}
