import type { FieldType, FormDef, OptionSource } from '@starter/shared';

import type { IFormDefinition, IFormField } from '@introspection/index';

/**
 * The served form as the shared rules read it: GraphQL sends enum NAMES
 * (`TEXT`, `USERS`), the rules use the values (`text`, `users`).
 * With it the page validates exactly as the API will.
 */
export const defOf = (form: IFormDefinition): FormDef => ({
  name: form.name,
  fields: form.fields.map((f) => ({
    name: f.name,
    type: f.type.toLowerCase() as FieldType,
    required: f.required,
    min: f.min ?? undefined,
    max: f.max ?? undefined,
    maxLength: f.maxLength ?? undefined,
    pattern: f.pattern ?? undefined,
    options: f.options.length ? f.options.map((o) => o.value) : undefined,
    optionsFrom: (f.optionsFrom?.toLowerCase() as OptionSource) ?? undefined,
    visibleWhen: f.visibleWhen ?? undefined,
    value: f.value ?? undefined,
    half: f.half,
  })),
});

export const typeOf = (f: IFormField) => f.type.toLowerCase() as FieldType;
