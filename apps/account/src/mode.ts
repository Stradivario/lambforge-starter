/**
 * Lambda `account`: a PRIVATE federation subgraph. Only the gateway reaches
 * it, so the `user` header the gateway forwards is trusted. Imported FIRST
 * by main.ts, before any module reads the environment.
 */
process.env.TRUST_GATEWAY_USER_HEADER = 'true';
