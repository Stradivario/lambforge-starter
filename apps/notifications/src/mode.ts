/**
 * Lambda `notifications`: a PRIVATE federation subgraph. Only the gateway reaches
 * it, so the `user` header the gateway forwards is trusted. Imported FIRST
 * by main.ts, before any module reads the environment.
 */
process.env.TRUST_GATEWAY_USER_HEADER = 'true';
// the outbox listener: delivers what every other app wrote and nudged
process.env.NOTIFICATION_DELIVERY = 'listener';
