import { Bootstrap } from '@gapi/core';

import { ENVIRONMENT } from '@app/app.constants';
import { AppModule } from '@app/app.module';

/* The Lambforge runtime applies this export to its own server (graphql path,
   CORS); locally the same object goes to CoreModule.forRoot(). */
export { LambforgeConfig } from '@config';

Bootstrap(AppModule).subscribe(() => {
  const url = `http://localhost:${ENVIRONMENT.GRAPHQL_API_PORT}${ENVIRONMENT.GRAPHQL_API_ENDPOINT}`;
  console.log(`[api] started at ${url}`);
  console.log(`[api] test query ${url}?query={status{status}}`);
});
