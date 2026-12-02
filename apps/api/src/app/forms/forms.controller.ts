import {
  Boom,
  Controller,
  GraphQLNonNull,
  GraphQLString,
  Query,
  Type,
} from '@gapi/core';
import { FORMS, formView, message } from '@starter/shared';

import type { GraphqlContext } from '@app/app.context';

import { FormDefinitionType } from './forms.types';

/**
 * The forms of the product (`@starter/shared` forms), served in the
 * caller's language. Served with `account`, for every page.
 */
@Controller()
export class FormsController {
  @Type(new GraphQLNonNull(FormDefinitionType))
  @Query(
    {
      name: {
        type: new GraphQLNonNull(GraphQLString),
        description: 'e.g. todo, announcement',
      },
    },
    {
      description:
        'A form definition in the caller language: fields, options, rules',
    },
  )
  form(_root: unknown, { name }: { name: string }, { user }: GraphqlContext) {
    const def = FORMS[name];
    if (!def) {
      throw Boom.notFound(
        message(user.lang, 'error.not-found', { thing: name }),
      );
    }
    const view = formView(def, user.lang);
    // GraphQL enums are upper case
    return {
      ...view,
      fields: view.fields.map((f) => ({
        ...f,
        type: f.type,
        optionsFrom: f.optionsFrom ?? null,
      })),
    };
  }
}
