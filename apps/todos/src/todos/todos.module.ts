import { Module } from '@gapi/core';

import { TodosController } from './todos.controller';
import { TodoJobs } from './todos.jobs';
import { TodoJobsResponder } from './todos.jobs.responder';
import { TodosService } from './todos.service';

/**
 * The example domain: a person's own todos (CRUD + a backend-defined form +
 * the audit trail + live changes + the daily reminder). Copy its shape for
 * your first domain (skill `add-feature`), then delete it. Its live events
 * are delivered by apps/subscriptions (the types: @starter/server live/).
 */
@Module({
  controllers: [TodosController],
  providers: [TodosService, TodoJobs, TodoJobsResponder],
})
export class TodosModule {}
