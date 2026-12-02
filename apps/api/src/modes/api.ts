/**
 * Deploy mode `api` (lambda `api`): the PRIVATE federation subgraph. Only the
 * gateway can reach it, so the `user` header the gateway forwards is trusted.
 * Queries and mutations; events it publishes reach the subscriptions lambda
 * over NATS. Imported FIRST by main.api.ts, before any module reads the env.
 */
process.env.API_MODE = 'api';
// every domain (app.constants DOMAINS); a split-off domain lists its own
process.env.API_DOMAINS = 'account,todos,notifications';
process.env.TRUST_GATEWAY_USER_HEADER = 'true';
