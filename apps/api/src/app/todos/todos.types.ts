import {
  GraphQLBoolean,
  GraphQLInputObjectType,
  GraphQLInt,
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
} from '@gapi/core';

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

export const JobReportType = new GraphQLObjectType({
  name: 'JobReport',
  description: 'What a run of the daily jobs did',
  fields: {
    date: required('The day it ran for, YYYY-MM-DD'),
    reminders: {
      type: new GraphQLNonNull(GraphQLInt),
      description: 'People reminded of their due todos',
    },
    redelivered: {
      type: new GraphQLNonNull(GraphQLInt),
      description: 'Notifications left in the outbox, delivered now',
    },
  },
});

export const listOf = (type: GraphQLObjectType) =>
  new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(type)));
