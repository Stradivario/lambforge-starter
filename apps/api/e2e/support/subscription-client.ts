/**
 * A minimal GraphQL-over-WebSocket client for the e2e suite - the protocol
 * the app's Apollo client speaks (`subscriptions-transport-ws`, subprotocol
 * `graphql-ws`), on Node's built-in WebSocket:
 *
 *   -> connection_init { authorization }      <- connection_ack
 *   -> start { id, payload: { query } }       <- data { id, payload } ...
 *
 *   const socket = await connectSocket(api.wsUrl, `Bearer ${token}`);
 *   const events = socket.subscribe('subscription { noteEvents { type } }');
 *   expect(await events.next()).toEqual({ data: { noteEvents: {...} } });
 *   socket.close();
 */
export interface SubscriptionResult {
  data?: Record<string, unknown> | null;
  errors?: { message: string }[];
}

export interface SubscriptionStream {
  /** The next result (waits up to `timeoutMs`, then rejects). */
  next(timeoutMs?: number): Promise<SubscriptionResult>;
  /** Everything received so far. */
  received: SubscriptionResult[];
}

export interface SubscriptionSocket {
  subscribe(query: string, variables?: object): SubscriptionStream;
  close(): void;
}

export function connectSocket(
  url: string,
  authorization?: string,
): Promise<SubscriptionSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, 'graphql-ws');
    const streams = new Map<
      string,
      { received: SubscriptionResult[]; waiting: (() => void)[] }
    >();
    let nextId = 1;
    const timer = setTimeout(
      () => reject(new Error(`no connection_ack from ${url} in 5 s`)),
      5000,
    );

    ws.addEventListener('open', () =>
      ws.send(
        JSON.stringify({
          type: 'connection_init',
          payload: authorization ? { authorization } : {},
        }),
      ),
    );
    ws.addEventListener('error', () => {
      clearTimeout(timer);
      reject(new Error(`WebSocket to ${url} failed`));
    });
    ws.addEventListener('message', (message) => {
      const { type, id, payload } = JSON.parse(String(message.data));
      if (type === 'connection_ack') {
        clearTimeout(timer);
        return resolve({ subscribe, close: () => ws.close() });
      }
      if (type === 'connection_error') {
        clearTimeout(timer);
        return reject(new Error(`connection refused: ${payload?.message}`));
      }
      const stream = streams.get(id);
      if (!stream) return;
      if (type === 'data') stream.received.push(payload);
      // a subscription that could not start: { message } or [{ message }]
      if (type === 'error') {
        stream.received.push({ errors: [payload].flat() });
      }
      stream.waiting.splice(0).forEach((wake) => wake());
    });

    function subscribe(query: string, variables = {}): SubscriptionStream {
      const id = String(nextId++);
      const stream = { received: [] as SubscriptionResult[], waiting: [] };
      streams.set(id, stream as never);
      ws.send(
        JSON.stringify({ id, type: 'start', payload: { query, variables } }),
      );
      let read = 0;
      return {
        received: stream.received,
        next: (timeoutMs = 5000) =>
          new Promise((ok, fail) => {
            const take = () => ok(stream.received[read++]);
            if (stream.received.length > read) return take();
            const timeout = setTimeout(
              () => fail(new Error(`no event in ${timeoutMs} ms`)),
              timeoutMs,
            );
            (stream.waiting as (() => void)[]).push(() => {
              clearTimeout(timeout);
              take();
            });
          }),
      };
    }
  });
}

/**
 * The protocol has no "subscribed" acknowledgement: give the server a moment
 * to register a fresh subscription before publishing to it.
 */
export const settle = (ms = 250) => new Promise((ok) => setTimeout(ok, ms));
