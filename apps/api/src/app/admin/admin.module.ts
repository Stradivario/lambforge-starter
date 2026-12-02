import { Module } from '@gapi/core';

import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

/**
 * The platform admin panel (ADMIN only). It reads every collection through
 * the database layer (never a domain's code). Served with `account`.
 */
@Module({
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
