/* eslint-disable prettier/prettier */

function strEnum<T extends string>(o: Array<T>): { [K in T]: K } {
  return o.reduce((res, key) => {
    res[key] = key;
    return res;
  }, Object.create(null));
}
export const DocumentTypes = strEnum(['note.fragment.graphql',
'create-note.mutation.graphql',
'delete-note.mutation.graphql',
'notes.query.graphql',
'note-events.subscription.graphql',
'viewer.query.graphql']);
export type DocumentTypes = keyof typeof DocumentTypes;