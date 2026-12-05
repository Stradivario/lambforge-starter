import {
  GraphQLBoolean,
  GraphQLEnumType,
  GraphQLFloat,
  GraphQLInt,
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
} from '@gapi/core';
import { FIELD_TYPES, OPTION_SOURCES } from '@starter/shared';

const required = (description: string) => ({
  type: new GraphQLNonNull(GraphQLString),
  description,
});
const strings = () =>
  new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(GraphQLString)));

export const FieldTypeType = new GraphQLEnumType({
  name: 'FormFieldType',
  description: 'How a field is entered',
  values: Object.fromEntries(
    FIELD_TYPES.map((t) => [t.toUpperCase(), { value: t }]),
  ),
});

export const OptionSourceType = new GraphQLEnumType({
  name: 'FormOptionSource',
  description: 'Options the page fills from its own data',
  values: Object.fromEntries(
    OPTION_SOURCES.map((t) => [t.toUpperCase(), { value: t }]),
  ),
});

export const FormOptionType = new GraphQLObjectType({
  name: 'FormOption',
  fields: { value: required('Sent value'), label: required('Shown label') },
});

export const FormConditionType = new GraphQLObjectType({
  name: 'FormCondition',
  description: 'Shown only while another field has one of these values',
  fields: {
    field: required('The other field'),
    in: { type: strings(), description: 'Its values' },
  },
});

export const FormFieldType = new GraphQLObjectType({
  name: 'FormField',
  fields: {
    name: required('The input field it fills'),
    type: { type: new GraphQLNonNull(FieldTypeType) },
    label: required('In the caller language'),
    placeholder: { type: GraphQLString },
    hint: { type: GraphQLString },
    required: { type: new GraphQLNonNull(GraphQLBoolean) },
    min: { type: GraphQLFloat },
    max: { type: GraphQLFloat },
    maxLength: { type: GraphQLInt },
    pattern: {
      type: GraphQLString,
      description: 'A regular expression the value must match',
    },
    options: {
      type: new GraphQLNonNull(
        new GraphQLList(new GraphQLNonNull(FormOptionType)),
      ),
      description: 'Fixed options (empty when the page supplies them)',
    },
    optionsFrom: { type: OptionSourceType },
    visibleWhen: { type: FormConditionType },
    value: { type: GraphQLString, description: 'The starting value' },
    half: {
      type: new GraphQLNonNull(GraphQLBoolean),
      description: 'Half a row on a wide screen',
    },
  },
});

export const FormDefinitionType = new GraphQLObjectType({
  name: 'FormDefinition',
  description:
    'A form defined on the server (@starter/shared forms): rendered by the page, validated by both with the same rules',
  fields: {
    name: required('Form name'),
    fields: {
      type: new GraphQLNonNull(
        new GraphQLList(new GraphQLNonNull(FormFieldType)),
      ),
    },
  },
});
