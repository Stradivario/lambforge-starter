import {
  GraphQLBoolean,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
} from '@gapi/core';

/**
 * The live events of the example domain: what apps/todos publishes and
 * apps/subscriptions delivers. Both apps serve these types, so they are
 * defined once, here. Replace the example? Delete this file with it.
 */
const required = (description: string) => ({
  type: new GraphQLNonNull(GraphQLString),
  description,
});
const optional = (description: string) => ({
  type: GraphQLString,
  description,
});
const flag = (description: string) => ({
  type: new GraphQLNonNull(GraphQLBoolean),
  description,
});

export const TodoType = new GraphQLObjectType({
  name: 'Todo',
  description: "One of the signed-in person's todos",
  fields: {
    id: required('Todo id'),
    title: required('What needs doing'),
    notes: optional('Notes'),
    priority: required('LOW, NORMAL or HIGH'),
    dueDate: optional('Due date, YYYY-MM-DD'),
    remind: flag('Remind the person when it is due'),
    done: flag('Done'),
    doneAt: optional('When it was done (ISO)'),
    overdue: flag('Open, and the due date has passed'),
    createdAt: required('Created (ISO)'),
    updatedAt: required('Last changed (ISO)'),
  },
});

export const TodoChangeType = new GraphQLObjectType({
  name: 'TodoChange',
  description: 'A todo of the person changed - on any of their devices',
  fields: {
    todo: { type: new GraphQLNonNull(TodoType) },
    deleted: flag('It was deleted (`todo` is its last state)'),
  },
});

/** The live channel of ONE person's todos (all their devices listen). */
export const todosChannel = (userId: string) =>
  `todos.${userId.replace(/[^A-Za-z0-9_-]/g, '_')}`;
