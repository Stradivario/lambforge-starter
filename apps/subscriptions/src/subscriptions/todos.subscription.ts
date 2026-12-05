import {
  Boom,
  Controller,
  GraphQLNonNull,
  PubSubService,
  Subscribe,
  Subscription,
  Type,
} from '@gapi/core';
import type { GraphqlContext } from '@starter/server';
import { TodoChangeType, todosChannel } from '@starter/server';
import type { ITodoChange } from '@starter/shared';
import { message } from '@starter/shared';

/**
 * Live todos: every change of the person's todos, on every device they have
 * open. Deployed, served by the public `subscriptions` lambda.
 *
 * `@Subscribe` runs ONCE, when a client subscribes, with the socket's
 * context: the channel comes from the VERIFIED user - never an argument.
 */
@Controller()
export class TodosSubscription {
  constructor(private pubsub: PubSubService) {}

  @Type(new GraphQLNonNull(TodoChangeType))
  @Subscribe(
    (self: TodosSubscription, _args: unknown, context: GraphqlContext) => {
      const user = context?.user;
      if (!user || (user.type !== 'USER' && user.type !== 'ADMIN')) {
        throw Boom.unauthorized(message(user?.lang ?? 'en', 'error.sign-in'));
      }
      return self.pubsub.asyncIterator(todosChannel(user.id));
    },
  )
  @Subscription(
    {},
    { description: "A change of the signed-in person's todos, on any device" },
  )
  todoChanged(event: ITodoChange) {
    return event;
  }
}
