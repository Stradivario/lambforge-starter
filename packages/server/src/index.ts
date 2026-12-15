/**
 * What every API app stands on - ONE package, a folder per layer, lowest
 * first (ESLint keeps the order: a layer never imports one above it):
 *   base      ENVIRONMENT, the context types, the errors
 *   database  the document store (Stores over MongoDB / memory)
 *   auth      who is calling, permission maps, the socket's auth
 *   changes   "this changed, by id" to everyone who sees it (LiveChanges)
 *   audit     who changed what (the activity log)
 *   notifier  telling people: outbox, e-mail, push, the Notification type
 * Only what more than one app uses lives here; an app's own code stays in
 * the app. TypeScript, bundled by each app - no build of its own.
 */
export * from './audit';
export * from './auth';
export * from './base';
export * from './changes';
export * from './database';
export * from './notifier';
