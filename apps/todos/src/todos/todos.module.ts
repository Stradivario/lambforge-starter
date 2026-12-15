import { Module } from '@gapi/core';

import { TodosController } from './todos.controller';
import { TodoJobs } from './todos.jobs';
import { TodoJobsResponder } from './todos.jobs.responder';
import { TodosService } from './todos.service';

/**
 * The example domain: a person's own todos (CRUD + a backend-defined form +
 * the audit trail + live changes + the daily reminder). Copy its shape for
 * your first domain (skill `add-feature`), then delete it. A change is told
 * by id (`LiveChanges`, kind `Todo`), delivered by apps/subscriptions.
 */
@Module({
  controllers: [TodosController],
  providers: [TodosService, TodoJobs, TodoJobsResponder],
})
export class TodosModule {}
