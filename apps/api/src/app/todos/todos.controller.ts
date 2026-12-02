import {
  Controller,
  GraphQLBoolean,
  GraphQLNonNull,
  GraphQLString,
  Mutation,
  Query,
  Type,
} from '@gapi/core';
import type { ITodoInput, ITodoUpdateInput } from '@starter/shared';

import type { GraphqlContext } from '@app/app.context';

import { TodoJobs } from './todos.jobs';
import { TodosService } from './todos.service';
import {
  JobReportType,
  listOf,
  TodoInputType,
  TodoType,
  TodoUpdateInputType,
} from './todos.types';

const id = {
  id: { type: new GraphQLNonNull(GraphQLString), description: 'Todo id' },
};

/**
 * Thin: arguments in, the service's Observable out. Who may call each field
 * is in auth/permissions; whose todo it is, in the service.
 */
@Controller()
export class TodosController {
  constructor(
    private service: TodosService,
    private jobs: TodoJobs,
  ) {}

  @Type(listOf(TodoType))
  @Query(
    { openOnly: { type: GraphQLBoolean, description: 'Only the open ones' } },
    {
      description: "The caller's todos: open first, the nearest due date first",
    },
  )
  todos(
    _r: unknown,
    { openOnly }: { openOnly?: boolean | null },
    { user }: GraphqlContext,
  ) {
    return this.service.list(user, !!openOnly);
  }

  @Type(new GraphQLNonNull(TodoType))
  @Query(id, { description: 'One of the caller’s todos' })
  todo(_r: unknown, a: { id: string }, { user }: GraphqlContext) {
    return this.service.get(user, a.id);
  }

  @Type(new GraphQLNonNull(TodoType))
  @Mutation(
    { input: { type: new GraphQLNonNull(TodoInputType) } },
    { description: 'Add a todo (checked with the `todo` form)' },
  )
  createTodo(_r: unknown, a: { input: ITodoInput }, { user }: GraphqlContext) {
    return this.service.create(user, a.input);
  }

  @Type(new GraphQLNonNull(TodoType))
  @Mutation(
    { ...id, input: { type: new GraphQLNonNull(TodoUpdateInputType) } },
    { description: 'Change a todo: only the fields that change' },
  )
  updateTodo(
    _r: unknown,
    a: { id: string; input: ITodoUpdateInput },
    { user }: GraphqlContext,
  ) {
    return this.service.update(user, a.id, a.input);
  }

  @Type(new GraphQLNonNull(TodoType))
  @Mutation(
    { ...id, done: { type: new GraphQLNonNull(GraphQLBoolean) } },
    { description: 'Tick a todo off, or open it again' },
  )
  setTodoDone(
    _r: unknown,
    a: { id: string; done: boolean },
    { user }: GraphqlContext,
  ) {
    return this.service.setDone(user, a.id, a.done);
  }

  @Type(new GraphQLNonNull(GraphQLBoolean))
  @Mutation(id, { description: 'Delete a todo' })
  deleteTodo(_r: unknown, a: { id: string }, { user }: GraphqlContext) {
    return this.service.remove(user, a.id);
  }

  @Type(new GraphQLNonNull(JobReportType))
  @Mutation(
    {},
    {
      description:
        'SYSTEM only (the scheduler lambda): remind people of their due todos, deliver what the outbox still holds. Safe to call more than once a day',
    },
  )
  runDailyJobs() {
    return this.jobs.runDaily();
  }
}
