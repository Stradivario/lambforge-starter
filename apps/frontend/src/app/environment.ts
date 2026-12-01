/**
 * Build-time settings. Parcel inlines `process.env.X` when the bundle is
 * built, so a value comes from the environment of `parcel build` (the root
 * `npm run deploy -- web` sets GRAPH_URL / GRAPH_WS_URL for the project) and
 * the default is local development. Everything here ships to the browser:
 * never a secret.
 */
export const isDevelopment = () => process.env.NODE_ENV === 'development';

export const ENVIRONMENT = {
  /**
   * The GraphQL endpoint. Local: the API itself (it verifies the Bearer
   * token). Deployed: the federation gateway,
   * https://functions.lambforge.com/<projectId>/gateway
   */
  GRAPH_URL: process.env.GRAPH_URL || 'http://localhost:9000/graphql',
  /**
   * WebSocket endpoint for GraphQL subscriptions (the socket opens with the
   * first subscription). The gateway does not proxy WebSockets. Local: the
   * API itself (one process serves both). Deployed: the public lambda
   * `api-subscriptions`, wss://functions.lambforge.com/<projectId>/subscriptions
   */
  GRAPH_WS_URL: process.env.GRAPH_WS_URL || 'ws://localhost:9000/subscriptions',
  /** Shown in the header and the page title. */
  APP_NAME: process.env.APP_NAME || 'Lambforge starter',
};
