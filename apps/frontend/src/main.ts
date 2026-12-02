import { Bootstrap } from '@rxdi/core';

import { AppModule } from './app/app.module';
import { ENVIRONMENT } from './app/environment';

// The brand of this deployment (APP_NAME: build or /lambforge-config.json).
document.title = ENVIRONMENT.APP_NAME;

Bootstrap(AppModule, { init: false }).subscribe({
  error: (err) => console.error(err),
});

// The installed app: offline page, push notifications (src/service-worker.ts).
// The URL stays a literal so Parcel emits a stable /service-worker.js. On
// localhost it is off (Parcel's HMR and a cache fight) unless
// localStorage['sw-dev'] = '1' - set it to try push locally.
if ('serviceWorker' in navigator) {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (local && localStorage.getItem('sw-dev') !== '1') {
    navigator.serviceWorker
      .getRegistrations()
      .then((all) => all.forEach((r) => r.unregister()));
  } else {
    navigator.serviceWorker
      .register(new URL('service-worker.ts', import.meta.url), {
        type: 'module',
        scope: '/',
      })
      .catch((e: Error) => {
        // shown on the profile page: push can not work without it
        (window as unknown as { __swError?: string }).__swError = e.message;
        console.error('[pwa] service worker not registered:', e.message);
      });
  }
}

// Parcel HMR: drop the old tree, the new bundle renders a fresh one.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const hot = (module as any).hot;
if (hot) hot.dispose(() => (document.body.innerHTML = ''));
