import { Module } from '@gapi/core';

import { ChangesModule } from '../changes';
import { AuditLog } from './audit-log';

/**
 * The audit layer: below every domain, above the database. Any domain
 * injects `AuditLog` to record what a person changed. Every entry also
 * tells the person "Activity created" (LiveChanges, imported here - so every
 * app that records changes can tell its own).
 */
@Module({ imports: [ChangesModule], providers: [AuditLog] })
export class AuditModule {}
