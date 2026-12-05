/**
 * Local development: every app's module, HTTP + WebSocket, verifies Bearer
 * tokens itself (trusts no `user` header). Never deployed. Imported FIRST.
 */
// one process: it delivers its own notifications at once
process.env.NOTIFICATION_DELIVERY = 'here';
