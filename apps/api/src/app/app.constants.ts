export const isDevelopment = () => process.env.NODE_ENV !== 'production';

export type Persistence = 'memory' | 'mongo';
export type PubSub = 'nats' | 'memory';

/**
 * Everything the app reads from the environment, in one place. Deployed, the
 * values come from the `environment` secret (lambforge.yaml `envSecrets`
 * copies it into process.env before this file loads); locally from `.env`.
 */
export const ENVIRONMENT = {
  GRAPHQL_API_ENDPOINT: process.env.GRAPHQL_API_ENDPOINT ?? '/graphql',
  GRAPHQL_API_PORT: Number(process.env.GRAPHQL_API_PORT) || 9000,
  /**
   * Deploy mode (src/modes/*, lambforge.yaml API_MODE):
   *   local         - your machine (`gcli start`): HTTP + WebSocket in one
   *                   process, verifies Bearer tokens itself
   *   api           - the private federation subgraph behind the gateway
   *   subscriptions - the public WebSocket server, subscriptions only
   */
  API_MODE: process.env.API_MODE ?? 'local',
  SUBSCRIPTIONS_ONLY: process.env.SUBSCRIPTIONS_ONLY === 'true',
  /**
   * Where data lives. `memory` keeps it in the process (development, specs,
   * e2e - nothing to run); `mongo` is required in production.
   */
  PERSISTENCE: (process.env.PERSISTENCE ??
    (isDevelopment() ? 'memory' : 'mongo')) as Persistence,
  MONGO_URI: process.env.MONGO_URI ?? 'mongodb://localhost:27017/starter',
  /**
   * How published events reach subscribers. `nats` (the default, everywhere):
   * every replica and both lambdas (api publishes, subscriptions delivers)
   * share events. `memory`: this process only - specs and e2e.
   */
  PUBSUB: (process.env.PUBSUB ?? 'nats') as PubSub,
  NATS_SERVER_URI: process.env.NATS_SERVER_URI ?? 'nats://localhost:4222',
  NATS_SERVER_NAME: process.env.NATS_SERVER_NAME ?? 'starter-api',
  NATS_SERVER_LOGGING: process.env.NATS_SERVER_LOGGING === 'true',
  // No NATS within this time at startup -> the app does not start (pod fails).
  NATS_STARTUP_TIMEOUT_MS: Number(process.env.NATS_STARTUP_TIMEOUT_MS ?? 30000),
};
