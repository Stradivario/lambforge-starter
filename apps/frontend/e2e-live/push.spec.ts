import { expect, test } from '@playwright/test';

import { open, signIn, unique } from './support/people';
import { startPushService } from './support/push-service';

/**
 * Web push, every hop for real except the push network itself:
 *  1. the page: this device can be turned on (the API has a VAPID key) - a
 *     real subscription needs the browser's push service, which a headless
 *     browser does not have, so the page must say so instead of hanging;
 *  2. the API -> the push service: a device registered with a subscription
 *     made like a browser's; "Send a test" goes through the whole pipeline
 *     and the stand-in push service DECRYPTS what a device would get;
 *  3. the push service -> the device: that exact payload is delivered to the
 *     real service worker (DevTools' ServiceWorker.deliverPushMessage) and
 *     it shows the notification.
 */
test('push: the page, the API to the push service, the service worker shows it', async ({
  browser,
}) => {
  const id = unique();
  const ana = await signIn(browser, `push-${id}`, {
    name: 'Ana Push',
    push: true,
  });

  // 1. the page
  await open(ana, '/profile');
  const state = ana.page.getByTestId('profile-device-state');
  await expect(state).toHaveAttribute('data-state', 'off');
  await ana.page.getByTestId('profile-push-enable').click();
  await expect(
    ana.page.locator(
      '[data-testid="profile-device-state"][data-state="on"], [data-testid="profile-error"]',
    ),
  ).toBeVisible({ timeout: 20_000 });

  // 2. the API -> the push service
  const push = await startPushService();
  try {
    await ana.graphql(
      'mutation ($s: PushSubscriptionInput!, $ua: String) { savePushSubscription(subscription: $s, userAgent: $ua) { id label } }',
      {
        s: push.subscription,
        ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36',
      },
    );
    await ana.page.reload();
    await expect(
      ana.page.getByTestId('profile-device-row').first(),
    ).toContainText('Chrome on Linux');
    await ana.page.getByTestId('profile-push-test').click();
    const { payload, headers } = await push.next();
    expect(payload).toEqual({
      title: 'Notifications work',
      body: expect.stringContaining('test you asked for'),
      link: '/profile',
      tag: expect.stringMatching(/^TEST-/),
      category: 'SYSTEM',
    });
    // signed with the API's VAPID key, sent with an expiry
    expect(String(headers.authorization)).toMatch(/^vapid t=/);
    expect(Number(headers.ttl)).toBeGreaterThan(0);

    // ...and it is in the bell
    await expect(ana.page.getByTestId('unread')).toBeVisible();

    // 3. the push service -> the device: the service worker shows it
    const cdp = await ana.page.context().newCDPSession(ana.page);
    await cdp.send('ServiceWorker.enable');
    const registration = await new Promise<string>((ok) =>
      cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => {
        const r = (
          e.registrations as { registrationId: string; scopeURL: string }[]
        ).find((x) => x.scopeURL.startsWith('http://localhost'));
        if (r) ok(r.registrationId);
      }),
    );
    await cdp.send('ServiceWorker.deliverPushMessage', {
      origin: new URL(ana.page.url()).origin,
      registrationId: registration,
      data: JSON.stringify(payload),
    });
    await expect
      .poll(
        () =>
          ana.page.evaluate(() =>
            navigator.serviceWorker.ready
              .then((r) => r.getNotifications())
              .then((all) => all.map((n) => `${n.title} | ${n.body}`)),
          ),
        { timeout: 15_000 },
      )
      .toContainEqual(expect.stringContaining('Notifications work'));

    // removing the device stops push to it
    await ana.page.getByTestId('profile-device-remove').first().click();
    await expect(ana.page.getByTestId('profile-devices-none')).toBeVisible();
  } finally {
    await push.stop();
  }
});
