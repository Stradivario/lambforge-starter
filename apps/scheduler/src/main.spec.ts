import { firstValueFrom } from 'rxjs';

import handler, { Bus, Connect, JOBS_SUBJECT, runJobs } from './main';

const DAILY = { date: '2026-12-01', reminders: 3, redelivered: 1 };

/** NATS is the boundary: a fake bus that records what was asked. */
const bus = (answers: Record<string, unknown>) => {
  const asked: { subject: string; timeout: number }[] = [];
  let closed = false;
  const fake: Bus = {
    request: async (subject, _data, timeout) => {
      asked.push({ subject, timeout });
      if (!(subject in answers)) throw new Error('503 no responders');
      const answer = answers[subject] as { failed?: string };
      // what @rxdi/nats throws for a handler that failed in the API
      if (answer.failed) throw new Error(`${subject}: ${answer.failed}`);
      return answer;
    },
    close: async () => {
      closed = true;
    },
  };
  const connect: Connect = async () => fake;
  return { asked, connect, closed: () => closed };
};

describe('scheduler', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('asks the daily jobs over NATS; closes the connection', async () => {
    const b = bus({ [`${JOBS_SUBJECT}.daily`]: DAILY });
    expect(
      await firstValueFrom(
        runJobs({ NATS_SERVER_URI: 'nats://n:4222' }, b.connect),
      ),
    ).toEqual({ daily: DAILY });
    expect(b.asked.map((a) => a.subject)).toEqual(['starter.jobs.daily']);
    expect(b.closed()).toBe(true);
  });

  it('a job that failed in the API is a failure', async () => {
    const b = bus({
      [`${JOBS_SUBJECT}.daily`]: { failed: 'Mongo down' },
    });
    await expect(
      firstValueFrom(runJobs({ NATS_SERVER_URI: 'nats://n:4222' }, b.connect)),
    ).rejects.toThrow('starter.jobs.daily: Mongo down');
    // the trigger retries (500)
    expect(b.asked).toHaveLength(1);
    expect(b.closed()).toBe(true);
  });

  it('nobody answering is a failure too', async () => {
    const b = bus({});
    await expect(
      firstValueFrom(runJobs({ NATS_SERVER_URI: 'nats://n:4222' }, b.connect)),
    ).rejects.toThrow('no responders');
  });

  it('does not connect without NATS_SERVER_URI', async () => {
    const b = bus({});
    await expect(firstValueFrom(runJobs({}, b.connect))).rejects.toThrow(
      'NATS_SERVER_URI',
    );
    expect(b.asked).toEqual([]);
  });

  it('answers 500 when it fails, so the trigger retries', async () => {
    const response = await handler({
      request: { method: 'POST', headers: {} },
      getSecret: (async () => ({})) as never,
    });
    expect(response).toMatchObject({ status: 500, body: { ok: false } });
  });
});
