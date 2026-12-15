import { Module } from '@gapi/core';

import { LiveChanges } from './changes';

/**
 * Live changes: any domain injects `LiveChanges` to tell who sees a thing
 * that it changed (published to NATS, delivered by apps/subscriptions).
 * The audit layer imports it, so every app that records changes has it.
 */
@Module({ providers: [LiveChanges] })
export class ChangesModule {}
