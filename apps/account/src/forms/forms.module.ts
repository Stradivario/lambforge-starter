import { Module } from '@gapi/core';

import { FormsController } from './forms.controller';

/** Backend-defined forms (served with `account`). */
@Module({ controllers: [FormsController] })
export class FormsModule {}
