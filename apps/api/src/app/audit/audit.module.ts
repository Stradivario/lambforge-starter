import { Module } from '@gapi/core';

import { AuditLog } from './audit-log';

/**
 * The audit layer: below every domain, above the database. Any domain
 * injects `AuditLog` to record what a person changed.
 */
@Module({ providers: [AuditLog] })
export class AuditModule {}
