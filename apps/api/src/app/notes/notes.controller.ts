import {
  Controller,
  GraphQLBoolean,
  GraphQLList,
  GraphQLNonNull,
  GraphQLString,
  Mutation,
  Query,
  Type,
} from '@gapi/core';
import type { INoteInput } from '@starter/shared';

import type { GraphqlContext } from '@app/app.context';

import { NotesService } from './notes.service';
import { NoteInputType, NoteType } from './notes.types';

/**
 * Thin resolvers: unpack the arguments, pass the caller's id, return the
 * service's Observable. The owner always comes from `context.user` (set from
 * the verified token), never from an argument. Who may call what:
 * `auth/permissions` - a resolver missing there is denied.
 */
@Controller()
export class NotesController {
  constructor(private notesService: NotesService) {}

  @Type(new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(NoteType))))
  @Query({}, { description: "The signed-in user's notes, newest first" })
  notes(_root: unknown, _args: unknown, context: GraphqlContext) {
    return this.notesService.list(context.user.id);
  }

  @Type(new GraphQLNonNull(NoteType))
  @Mutation(
    { input: { type: new GraphQLNonNull(NoteInputType) } },
    { description: 'Create a note for the signed-in user' },
  )
  createNote(
    _root: unknown,
    { input }: { input: INoteInput },
    context: GraphqlContext,
  ) {
    return this.notesService.create(context.user.id, input);
  }

  @Type(new GraphQLNonNull(GraphQLBoolean))
  @Mutation(
    {
      id: {
        type: new GraphQLNonNull(GraphQLString),
        description: 'Id of the note to delete',
      },
    },
    { description: "Delete one of the signed-in user's notes" },
  )
  deleteNote(_root: unknown, { id }: { id: string }, context: GraphqlContext) {
    return this.notesService.remove(context.user.id, id);
  }
}
