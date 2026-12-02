import { firstValueFrom } from 'rxjs';

import handler, { RUN_DAILY_JOBS, runDailyJobs } from './main';

const REPORT = {
  date: '2026-12-01',
  reminders: 3,
  redelivered: 1,
};
const SETTINGS = {
  GATEWAY_URL: 'https://gw.example/gateway',
  SERVICE_KEY: 'key',
};

/** `fetch` is the boundary: a fake that records the call and answers. */
const answering = (body: object, status = 200) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const request = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return { status, json: async () => body };
  }) as never as typeof fetch;
  return { calls, request };
};

describe('scheduler', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('asks the gateway to run the daily jobs, as the service', async () => {
    const { calls, request } = answering({ data: { runDailyJobs: REPORT } });
    expect(await firstValueFrom(runDailyJobs(SETTINGS, request))).toEqual(
      REPORT,
    );
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://gw.example/gateway');
    expect(calls[0].init.headers).toMatchObject({ 'x-service-key': 'key' });
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      query: RUN_DAILY_JOBS,
    });
  });

  it('a refusal of the API is a failure (GraphQL errors arrive with 200)', async () => {
    const { request } = answering({
      data: null,
      errors: [{ message: 'Not allowed' }],
    });
    await expect(
      firstValueFrom(runDailyJobs(SETTINGS, request)),
    ).rejects.toThrow('Not allowed');
  });

  it('does not call anything without its settings', async () => {
    const { calls, request } = answering({});
    await expect(
      firstValueFrom(runDailyJobs({ GATEWAY_URL: '' }, request)),
    ).rejects.toThrow('GATEWAY_URL and SERVICE_KEY');
    expect(calls).toEqual([]);
  });

  it('answers 500 when it fails, so the trigger retries', async () => {
    const response = await handler({
      request: { method: 'POST', headers: {} },
      getSecret: (async () => ({})) as never,
    });
    expect(response).toMatchObject({ status: 500, body: { ok: false } });
  });
});
