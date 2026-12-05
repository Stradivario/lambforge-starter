import {
  GraphQLBoolean,
  GraphQLInputObjectType,
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
} from '@gapi/core';

// `Todo` and `TodoChange` are served by this app AND by the live stream
// (apps/subscriptions): one definition, in @starter/server (live/todos.ts).
export { TodoChangeType, TodoType } from '@starter/server';

/** The fields of the `todo` form (packages/shared/src/forms). */
const todoFields = (requireTitle: boolean) => ({
  title: {
    type: requireTitle ? new GraphQLNonNull(GraphQLString) : GraphQLString,
  },
  notes: { type: GraphQLString },
  priority: { type: GraphQLString },
  dueDate: {
    type: GraphQLString,
    description: 'YYYY-MM-DD, or empty for none',
  },
  remind: { type: GraphQLBoolean },
});

export const TodoInputType = new GraphQLInputObjectType({
  name: 'TodoInput',
  description: 'A new todo - checked with the `todo` form',
  fields: todoFields(true),
});

export const TodoUpdateInputType = new GraphQLInputObjectType({
  name: 'TodoUpdateInput',
  description: 'Only the fields that change',
  fields: todoFields(false),
});

export const listOf = (type: GraphQLObjectType) =>
  new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(type)));
