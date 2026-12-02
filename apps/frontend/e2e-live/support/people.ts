import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Browser, expect, Page } from '@playwright/test';

/**
 * People of the live suite: each one is a browser page signed in as a
 * distinct account. The app runs exactly as in production - only two things
 * are swapped at the network edge:
 *   - the app's API address (its development default) is answered by the
 *     live API;
 *   - every request to that API carries the person's real signed ID token
 *     (HTTP `Authorization`, the socket's `connection_init`), where Firebase
 *     would have put it.
 *
 *   const owner = await signIn(browser, 'olga', { name: 'Olga Petrova' });
 *   await owner.page.goto('/');
 *   await owner.graphql('{ me { viewer { id } } }')   // the API, as Olga
 */
interface LiveState {
  graphUrl: string;
  wsUrl: string;
  tokenUrl: string;
  serviceKey: string;
}

/** Where the app (development build) sends its calls by default. */
const APP_GRAPH_URL = 'http://localhost:9000/graphql';
const APP_WS_URL = 'ws://localhost:9000/subscriptions';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
};

export const live = (): LiveState =>
  JSON.parse(readFileSync(join(__dirname, '.live.json'), 'utf8'));

export interface Person {
  uid: string;
  email: string;
  page: Page;
  token: string;
  /** Call the API directly as this person (setup and checks, not the UI). */
  graphql<T = Record<string, unknown>>(
    query: string,
    variables?: Record<string, unknown>,
  ): Promise<T>;
}

export interface PersonOptions {
  name?: string;
  email?: string;
  /** false = an e-mail/password account that has not clicked the link yet */
  verified?: boolean;
  /** Grant notifications and run the service worker (push tests). */
  push?: boolean;
  lang?: 'bg' | 'en';
}

export const tokenFor = async (
  uid: string,
  options: PersonOptions = {},
): Promise<string> => {
  const url = new URL(live().tokenUrl);
  url.searchParams.set('uid', uid);
  url.searchParams.set('verified', options.verified === false ? '0' : '1');
  if (options.name) url.searchParams.set('name', options.name);
  if (options.email) url.searchParams.set('email', options.email);
  const { token } = (await (await fetch(url)).json()) as { token: string };
  return token;
};

/** POST to the live API with the given headers; throws on GraphQL errors. */
export const callApi = async <T>(
  headers: Record<string, string>,
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> => {
  const res = await fetch(live().graphUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-lang': 'en', ...headers },
    body: JSON.stringify({ query, variables }),
  });
  const body = (await res.json()) as {
    data: T;
    errors?: { message: string }[];
  };
  if (body.errors?.length) {
    throw new Error(body.errors.map((e) => e.message).join('; '));
  }
  return body.data;
};

/** What the scheduler lambda does once a day (`x-service-key` -> SYSTEM). */
export const runDailyJobs = () =>
  callApi<{ runDailyJobs: Record<string, number> }>(
    { 'x-service-key': live().serviceKey },
    'mutation { runDailyJobs { date reminders redelivered } }',
  );

export async function signIn(
  browser: Browser,
  uid: string,
  options: PersonOptions = {},
): Promise<Person> {
  const state = live();
  let token = await tokenFor(uid, options);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 860 },
    ...(options.push ? { permissions: ['notifications'] } : {}),
  });
  if (options.push) {
    // the service worker is off on localhost unless asked for
    await context.addInitScript(() => localStorage.setItem('sw-dev', '1'));
  }
  // the language is a preference of the browser, not of the account
  await context.addInitScript((lang) => {
    if (!localStorage.getItem('lang')) {
      localStorage.setItem('lang', lang);
    }
  }, options.lang ?? 'en');
  const page = await context.newPage();

  // The app talks to its development default (the dev server's build);
  // every call is answered by the live API instead, with the person's token.
  // (The run-time config is fetched with a SYNCHRONOUS request, which
  // Playwright can not intercept - so the address is swapped here.)
  await page.route(`${APP_GRAPH_URL}*`, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS });
    }
    const response = await route.fetch({
      url: state.graphUrl,
      headers: { ...request.headers(), authorization: `Bearer ${token}` },
    });
    return route.fulfill({
      response,
      headers: { ...response.headers(), ...CORS },
    });
  });
  // The socket: a proxy to the live API's, the token put into
  // `connection_init` where the app would have put Firebase's.
  await page.routeWebSocket(APP_WS_URL, (socket) => {
    const upstream = new WebSocket(state.wsUrl, 'graphql-ws');
    const pending: string[] = [];
    upstream.addEventListener('open', () => {
      pending.splice(0).forEach((frame) => upstream.send(frame));
    });
    upstream.addEventListener('message', (event) =>
      socket.send(String(event.data)),
    );
    upstream.addEventListener('close', () => socket.close());
    socket.onClose(() => upstream.close());
    socket.onMessage((message) => {
      const frame = JSON.parse(String(message)) as {
        type: string;
        payload?: object;
      };
      if (frame.type === 'connection_init') {
        frame.payload = {
          ...(frame.payload ?? {}),
          authorization: `Bearer ${token}`,
        };
      }
      const text = JSON.stringify(frame);
      if (upstream.readyState === WebSocket.OPEN) upstream.send(text);
      else pending.push(text);
    });
  });

  const person: Person = {
    uid,
    email: options.email ?? `${uid}@example.com`,
    page,
    get token() {
      return token;
    },
    set token(next: string) {
      token = next;
    },
    graphql: (query, variables) =>
      callApi({ authorization: `Bearer ${token}` }, query, variables),
  };
  return person;
}

/** A new token for the same account (e.g. after verifying the e-mail). */
export async function refreshToken(person: Person, options: PersonOptions) {
  person.token = await tokenFor(person.uid, options);
}

/** Open a page of the app and wait until the shell is ready. */
export async function open(person: Person, path: string) {
  await person.page.goto(path);
  await expect(person.page.locator('app-shell').first()).toBeVisible();
}

/** A unique suffix so tests never share an account or a title. */
export const unique = () => Math.random().toString(36).slice(2, 7);
