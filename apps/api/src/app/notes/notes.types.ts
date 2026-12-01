import {
  GraphQLInputObjectType,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
} from '@gapi/core';

/**
 * Hand-built graphql-js types - the schema is built from THESE, not from
 * TypeScript interfaces. Every type and field has a description (agents and
 * MCP tools read them). `GraphQLNonNull` on a field the API always provides,
 * so the generated `INote` has it non-optional.
 */
export const NoteType = new GraphQLObjectType({
  name: 'Note',
  description: 'A short text note that belongs to the signed-in user',
  fields: {
    id: { type: new GraphQLNonNull(GraphQLString), description: 'Note id' },
    title: {
      type: new GraphQLNonNull(GraphQLString),
      description: 'Title, 1-120 characters',
    },
    body: {
      type: new GraphQLNonNull(GraphQLString),
      description: 'Text, up to 4000 characters (may be empty)',
    },
    createdAt: {
      type: new GraphQLNonNull(GraphQLString),
      description: 'When it was created, ISO 8601 (UTC)',
    },
  },
});

export const NoteInputType = new GraphQLInputObjectType({
  name: 'NoteInput',
  description: 'Fields of a new note',
  fields: {
    title: {
      type: new GraphQLNonNull(GraphQLString),
      description: 'Title, 1-120 characters',
    },
    body: {
      type: GraphQLString,
      description: 'Text, up to 4000 characters (default: empty)',
    },
  },
});

export const NoteEventType = new GraphQLObjectType({
  name: 'NoteEvent',
  description: "One change of the signed-in user's notes",
  fields: {
    type: {
      type: new GraphQLNonNull(GraphQLString),
      description: 'CREATED or DELETED',
    },
    noteId: {
      type: new GraphQLNonNull(GraphQLString),
      description: 'Id of the note that changed',
    },
    note: {
      type: NoteType,
      description: 'The note after the change; null when it was deleted',
    },
  },
});
