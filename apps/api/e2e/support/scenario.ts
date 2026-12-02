import type { ApiServer, GraphqlResult } from './api-server';
import type { TokenIssuer } from './token-issuer';

/**
 * Shorthand for the e2e flows: a person (their signed token) talking to the
 * API. `as(uid)` returns a function that sends an operation as that user and
 * FAILS the test on a GraphQL error unless the caller asked for the result.
 */
export interface Person {
  /** The data of a successful call (throws on a GraphQL error). */
  <T = Record<string, never>>(query: string, variables?: object): Promise<T>;
  /** The raw `{ data, errors }` - for calls that are expected to be refused. */
  raw<T = Record<string, unknown>>(
    query: string,
    variables?: object,
  ): Promise<GraphqlResult<T>>;
  /** The error message of a refused call. */
  refused(query: string, variables?: object): Promise<string | undefined>;
}

export function people(api: ApiServer, issuer: TokenIssuer, lang = 'en') {
  return (uid: string): Person => {
    const raw: Person['raw'] = async (query, variables = {}) =>
      api.graphql(query, variables as Record<string, unknown>, {
        ...(await issuer.bearer(uid)),
        'x-lang': lang,
      }) as never;
    const person = (async (query: string, variables?: object) => {
      const result = await raw(query, variables);
      if (result.errors?.length) {
        throw new Error(`${uid}: ${result.errors[0].message}\n${query}`);
      }
      return result.data;
    }) as Person;
    person.raw = raw;
    person.refused = async (query, variables) =>
      (await raw(query, variables)).errors?.[0].message;
    return person;
  };
}

// --- the example domain (todos) ---

export const TODO_FIELDS =
  'id title notes priority dueDate remind done doneAt overdue';
export const CREATE_TODO = `mutation ($input: TodoInput!) {
  createTodo(input: $input) { ${TODO_FIELDS} }
}`;
export const UPDATE_TODO = `mutation ($id: String!, $input: TodoUpdateInput!) {
  updateTodo(id: $id, input: $input) { ${TODO_FIELDS} }
}`;
export const SET_DONE = `mutation ($id: String!, $done: Boolean!) {
  setTodoDone(id: $id, done: $done) { ${TODO_FIELDS} }
}`;
export const DELETE_TODO = `mutation ($id: String!) { deleteTodo(id: $id) }`;
export const TODOS = `query ($openOnly: Boolean) { todos(openOnly: $openOnly) { ${TODO_FIELDS} } }`;

let run = 0;
/** A fresh account id per call: suites share one API process. */
export const uid = (name: string) => `${name}${++run}`;
