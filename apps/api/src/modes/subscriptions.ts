/**
 * Deploy mode `subscriptions` (lambda `api-subscriptions`): the PUBLIC
 * WebSocket server. Serves only subscriptions (+ the runtime's `status`
 * probe); every query and mutation is refused (auth.providers RESOLVER_HOOK).
 * Never trusts a `user` header - anyone can reach this lambda: each socket
 * proves who it is with its own Bearer token (auth/subscription-auth.ts).
 * Imported FIRST by main.subscriptions.ts, before any module reads the env.
 */
process.env.API_MODE = 'subscriptions';
process.env.SUBSCRIPTIONS_ONLY = 'true';
process.env.TRUST_GATEWAY_USER_HEADER = 'false';
