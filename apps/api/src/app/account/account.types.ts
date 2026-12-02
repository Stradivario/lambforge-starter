import {
  GraphQLBoolean,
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

export const ViewerType = new GraphQLObjectType({
  name: 'Viewer',
  description: 'Who the current request is, as the API sees them',
  fields: {
    id: required('Account id (Firebase uid), or "guest"'),
    role: required('GUEST (not signed in), USER or ADMIN'),
    email: optional('Account e-mail'),
    emailVerified: {
      type: new GraphQLNonNull(GraphQLBoolean),
      description: 'Has the e-mail been verified',
    },
    name: optional('Display name'),
    picture: optional('Avatar URL'),
  },
});

export const MeType = new GraphQLObjectType({
  name: 'Me',
  description: 'The signed-in person (a guest: viewer only)',
  fields: {
    viewer: { type: new GraphQLNonNull(ViewerType) },
    firstSeenAt: optional('When this account first signed in here'),
  },
});

export const ActivityType = new GraphQLObjectType({
  name: 'Activity',
  description: 'One line of the audit trail: who changed what, and when',
  fields: {
    id: required('Entry id'),
    at: required('When (ISO)'),
    actor: required('Who did it'),
    action: required('What: one of ACTIVITY_ACTIONS (@starter/shared)'),
    subject: optional('The thing it happened to'),
    detail: optional('The specifics'),
  },
});

export const listOf = (type: GraphQLObjectType) =>
  new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(type)));
