import { Page, Route, WebSocketRoute } from '@playwright/test';

/**
 * GraphQL mocked per test: an in-memory state, a factory and an installer.
 * The browser, the dev server and the app are real; only the API is not - so
 * a spec needs no backend, no database and no sign-in, and it can assert the
 * EXACT payload the page sent (`state.calls`).
 *
 * Rules that save hours:
 * - match the OPERATION NAME inside the `.graphql` document (`query Notes`),
 *   not the file name;
 * - return every field the document selects (null included) with its
 *   `__typename`, or Apollo drops the result;
 * - an operation the mock does not know FAILS the test - it never falls
 *   through to a real API;
 * - subscriptions are mocked too (the WebSocket): `state.subscriptions`
 *   lists the open ones, `state.push(name, data)` delivers an event.
 */
export interface MockNote {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface MockViewer {
  id: string;
  role: 'GUEST' | 'USER' | 'ADMIN';
  email: string | null;
  name: string | null;
  picture: string | null;
}

export interface MockState {
  viewer: MockViewer;
  notes: MockNote[];
  /** Every mutation the page sent, in order. */
  calls: { operationName: string; variables: Record<string, unknown> }[];
  /** Every operation name the page sent (queries too). */
  operations: string[];
  /** operation name -> the error message the API answers with. */
  fail: Record<string, string>;
  /** Subscriptions the page has open, by operation name (`NoteEvents`). */
  subscriptions: string[];
  /**
   * Push an event to every open subscription of `operationName` - what the
   * server does when something happens elsewhere. `data` is the payload's
   * `data` (`{ noteEvents: {...} }`, with `__typename`s).
   */
  push(operationName: string, data: object): void;
}

/** A `NoteEvents` payload, as the API sends it. */
export const noteEvent = (
  type: 'CREATED' | 'DELETED',
  note: MockNote,
): object => ({
  noteEvents: {
    __typename: 'NoteEvent',
    type,
    noteId: note.id,
    note: type === 'CREATED' ? { __typename: 'Note', ...note } : null,
  },
});

export const GUEST: MockViewer = {
  id: 'guest',
  role: 'GUEST',
  email: null,
  name: null,
  picture: null,
};

export const ADA: MockViewer = {
  id: 'ada',
  role: 'USER',
  email: 'ada@example.com',
  name: 'Ada Lovelace',
  picture: null,
};

export const makeMockState = (o: Partial<MockState> = {}): MockState => ({
  viewer: ADA,
  notes: [],
  calls: [],
  operations: [],
  fail: {},
  subscriptions: [],
  // replaced by installGraphQLMock
  push: () => {
    throw new Error('installGraphQLMock(page, state) first');
  },
  ...o,
});

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
};

export async function installGraphQLMock(page: Page, state: MockState) {
  await installSubscriptionMock(page, state);
  await page.route('**/graphql', async (route: Route) => {
    const request = route.request();
    // The API is on another origin in development: answer the preflight.
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS });
    }
    const body = request.postDataJSON() as {
      operationName?: string;
      variables?: Record<string, unknown>;
    } | null;
    const op = body?.operationName ?? '';
    const variables = body?.variables ?? {};
    state.operations.push(op);

    const json = (payload: object) =>
      route.fulfill({ status: 200, headers: CORS, json: payload });
    const data = (d: object) => json({ data: d });
    if (state.fail[op]) {
      return json({ data: null, errors: [{ message: state.fail[op] }] });
    }

    switch (op) {
      case 'Viewer':
        return data({ viewer: { __typename: 'Viewer', ...state.viewer } });
      case 'Notes':
        return data({
          notes: state.notes.map((n) => ({ __typename: 'Note', ...n })),
        });
      case 'CreateNote': {
        state.calls.push({ operationName: op, variables });
        const input = variables.input as { title: string; body?: string };
        const note: MockNote = {
          id: `n${state.notes.length + 1}`,
          title: input.title,
          body: input.body ?? '',
          createdAt: '2026-01-15T10:00:00.000Z',
        };
        state.notes.unshift(note);
        return data({ createNote: { __typename: 'Note', ...note } });
      }
      case 'DeleteNote':
        state.calls.push({ operationName: op, variables });
        state.notes = state.notes.filter((n) => n.id !== variables.id);
        return data({ deleteNote: true });
      default:
        return json({
          data: null,
          errors: [{ message: `e2e mock: unknown operation "${op}"` }],
        });
    }
  });
}

/**
 * The WebSocket half (any URL ending in /subscriptions): speaks the protocol of the app's
 * Apollo client (subscriptions-transport-ws) - acknowledge the connection,
 * remember each `start`, and let the test push events with `state.push`.
 */
async function installSubscriptionMock(page: Page, state: MockState) {
  const open: { ws: WebSocketRoute; id: string; operationName: string }[] = [];
  state.push = (operationName, data) => {
    for (const s of open.filter((o) => o.operationName === operationName)) {
      s.ws.send(JSON.stringify({ type: 'data', id: s.id, payload: { data } }));
    }
  };
  await page.routeWebSocket('**/subscriptions', (ws) => {
    ws.onMessage((raw) => {
      const message = JSON.parse(String(raw));
      if (message.type === 'connection_init') {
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
