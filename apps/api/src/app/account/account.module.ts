import { Module } from '@gapi/core';

import { AccountController } from './account.controller';
import { AccountService } from './account.service';

/**
 * The `account` domain: who is calling (`me`, `viewer`), the record of an
 * account the admin panel lists (`users`), the person's own audit trail.
 * Served by the `api` lambda, with `admin` and `forms`.
 */
@Module({
  controllers: [AccountController],
  providers: [AccountService],
})
export class AccountModule {}
