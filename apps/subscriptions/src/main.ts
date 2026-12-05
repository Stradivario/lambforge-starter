// The flags first: set before any module reads the environment.
import './mode';

import { Bootstrap } from '@gapi/core';
import { ENVIRONMENT } from '@starter/server';

import { AppModule } from './app.module';

/* Important: the Lambforge runtime sets up CoreModule.forRoot() with it. */
export { LambforgeConfig } from './config';

Bootstrap(AppModule).subscribe(() => {
  const url = `http://localhost:${ENVIRONMENT.GRAPHQL_API_PORT}${ENVIRONMENT.GRAPHQL_API_ENDPOINT}`;
  console.log(`[subscriptions] started at ${url}`);
  console.log(`[subscriptions] test query ${url}?query={status{status}}`);
});
