// NEVER re-export './platform-auth' here: it is lazy (Firebase), loaded with
// import('@core/auth/platform-auth') by @core/session.
export * from './auth-token';
