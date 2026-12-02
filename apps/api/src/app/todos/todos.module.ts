import { Module } from '@gapi/core';

import { TodosController } from './todos.controller';
import { TodoJobs } from './todos.jobs';
import { TodosPubSubController } from './todos.pubsub.controller';
import { TodosService } from './todos.service';

/**
 * The example domain: a person's own todos (CRUD + a backend-defined form +
 * the audit trail + live changes + the daily reminder). Copy its shape for
 * your first domain (skill `add-feature`), then delete it.
 */
@Module({
  controllers: [TodosController, TodosPubSubController],
  providers: [TodosService, TodoJobs],
})
export class TodosModule {}
