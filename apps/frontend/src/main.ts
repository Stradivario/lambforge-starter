import { Bootstrap } from '@rxdi/core';

import { AppModule } from './app/app.module';

Bootstrap(AppModule, { init: false }).subscribe({
  error: (err) => console.error(err),
});

// Parcel HMR: drop the old tree, the new bundle renders a fresh one.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const hot = (module as any).hot;
if (hot) hot.dispose(() => (document.body.innerHTML = ''));
