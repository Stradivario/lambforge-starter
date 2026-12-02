import { Page, Route, WebSocketRoute } from '@playwright/test';
import { FieldNode, OperationDefinitionNode, parse, ValueNode } from 'graphql';

import { accountResolvers } from './mocks/account';
import { notificationsResolvers } from './mocks/notifications';
import { makeMockState, MockState } from './mocks/state';
import { todosResolvers } from './mocks/todos';

export * from './mocks/factories';
export * from './mocks/notifications';
export * from './mocks/state';
export * from './mocks/todos';

/**
 * GraphQL mocked per test: an in-memory state (`makeMockState`), resolvers
 * per ROOT FIELD (`e2e/support/mocks/<domain>.ts`) and this installer.
 * The browser, the dev server and the app are real; only the API is not - so
 * a spec needs no backend, no database and no sign-in, and it can assert the
 * EXACT payload the page sent (`state.calls`).
 *
 * The mock reads the request's document, so it answers a single document
 * and a combined one (`ApiProvider.readAll` - aliased root fields) alike.
 *
 * Rules that save hours:
 * - a root field without a resolver FAILS the test - it never falls through
 *   to a real API. A new field: add it to `mocks/<domain>.ts`;
 * - return every field the document selects (null included) with its
 *   `__typename`, or Apollo drops the result: build data with the factories
 *   (`mocks/factories.ts`), never by hand;
 * - `state.calls` lists every MUTATION sent, by operation name;
 * - `fail: { CreateTodo: 'message' }` (operation name or field name)
 *   makes the API refuse;
 * - subscriptions are mocked too (the WebSocket): `state.subscriptions`
 *   lists the open ones, `state.push(name, data)` delivers an event.
 */
export type Resolver = (
  args: Record<string, unknown>,
  state: MockState,
) => unknown;

const RESOLVERS: Record<string, Resolver> = {
  ...accountResolvers,
  ...todosResolvers,
  ...notificationsResolvers,
};

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
};

function valueOf(node: ValueNode, variables: Record<string, unknown>): unknown {
  switch (node.kind) {
    case 'Variable':
      return variables[node.name.value];
    case 'NullValue':
      return null;
    case 'ListValue':
      return node.values.map((v) => valueOf(v, variables));
    case 'ObjectValue':
      return Object.fromEntries(
        node.fields.map((f) => [f.name.value, valueOf(f.value, variables)]),
      );
    case 'IntValue':
    case 'FloatValue':
      return Number(node.value);
    default:
      return node.value;
  }
}

export async function installGraphQLMock(
  page: Page,
  state: MockState = makeMockState(),
) {
  await installSubscriptionMock(page, state);
  await page.route('**/graphql', async (route: Route) => {
    const request = route.request();
    // The API is on another origin in development: answer the preflight.
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS });
    }
    const body = request.postDataJSON() as {
      operationName?: string;
      query?: string;
      variables?: Record<string, unknown>;
    } | null;
    const name = body?.operationName ?? '';
    const variables = body?.variables ?? {};
    state.operations.push(name);
    state.langs.push(request.headers()['x-lang'] ?? '');

    const json = (payload: object) =>
      route.fulfill({ status: 200, headers: CORS, json: payload });
    const refuse = (message: string) =>
      json({ data: null, errors: [{ message }] });

    const operation = parse(body?.query ?? '').definitions.find(
      (d): d is OperationDefinitionNode => d.kind === 'OperationDefinition',
    );
    if (!operation) return refuse('e2e mock: no operation in the request');
    if (operation.operation === 'mutation') {
      state.calls.push({ operationName: name, variables });
    }
    if (state.fail[name]) return refuse(state.fail[name]);

    const data: Record<string, unknown> = {};
    for (const selection of operation.selectionSet.selections) {
      const field = selection as FieldNode;
      const fieldName = field.name.value;
      const resolver = RESOLVERS[fieldName];
      if (!resolver) {
        return refuse(`e2e mock: no resolver for "${fieldName}" (${name})`);
      }
      if (state.fail[fieldName]) return refuse(state.fail[fieldName]);
      const args = Object.fromEntries(
        (field.arguments ?? []).map((a) => [
          a.name.value,
          valueOf(a.value, variables),
        ]),
      );
      data[field.alias?.value ?? fieldName] = resolver(args, state);
    }
    return json({ data });
  });
}

/**
 * The WebSocket half (any URL ending in /subscriptions): speaks the protocol
 * of the app's Apollo client (subscriptions-transport-ws) - acknowledge the
 * connection, remember each `start`, and let the test push events with
 * `state.push`.
 */
async function installSubscriptionMock(page: Page, state: MockState) {
  const open: { ws: WebSocketRoute; id: string; operationName: string }[] = [];
  state.push = (operationName, data) => {
    for (const s of open.filter((o) => o.operationName === operationName)) {
      s.ws.send(JSON.stringify({ type: 'data', id: s.id, payload: { data } }));
    }
  };
  await page.routeWebSocket('**/subscriptions', (ws) => {
    let refused = false;
    ws.onMessage((raw) => {
      // a refused socket is dead: what the client still sends on it is lost
      if (refused) return;
      const message = JSON.parse(String(raw));
      if (message.type === 'connection_init') {
        state.socketInits.push(message.payload ?? {});
        state.socketInitAt.push(state.operations.length);
        if (state.refuseSockets > 0) {
          // what the subscriptions lambda answers an expired token
          state.refuseSockets--;
          refused = true;
          ws.send(
            JSON.stringify({
              type: 'connection_error',
              payload: { message: 'You are not authorized' },
            }),
          );
          return ws.close();
        }
        return ws.send(JSON.stringify({ type: 'connection_ack' }));
      }
      if (message.type === 'start') {
        const operationName = message.payload?.operationName ?? '';
        open.push({ ws, id: message.id, operationName });
        state.subscriptions.push(operationName);
      }
      if (message.type === 'stop') {
        const i = open.findIndex((o) => o.ws === ws && o.id === message.id);
        if (i >= 0) {
          state.subscriptions.splice(
            state.subscriptions.indexOf(open[i].operationName),
            1,
          );
          open.splice(i, 1);
        }
      }
    });
  });
}

/** Fails the test on any uncaught page error. Call before `page.goto`. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  return errors;
}
