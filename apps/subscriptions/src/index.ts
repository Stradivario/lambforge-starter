/**
 * The app's module(s) for local development: apps/api imports every app's
 * module into ONE process (docs/plans/api-split.md, S3). The lambda's
 * entry is src/main.ts.
 */
export { SubscriptionsModule } from './subscriptions';
