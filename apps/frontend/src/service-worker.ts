/// <reference lib="webworker" />
/**
 * The service worker: the app works as an installed app (PWA), shows an
 * offline page instead of the browser's error, and shows push notifications.
 *
 * - navigations: always the network (a new deploy is seen at once); offline
 *   -> /offline.html
 * - same-origin scripts, styles, fonts, images: stale-while-revalidate (the
 *   file names are content hashes); an HTML answer for a script (the static
 *   host's SPA fallback for a file that no longer exists) is never cached
 * - the API, the run-time config, other origins: never touched
 * - push: always shows a notification (a push without one costs the
 *   permission on Safari); a click opens / focuses the app on its page
 *
 * Bump VERSION to drop the old caches on the next visit.
 */
const VERSION = 'v1';
const STATIC = `static-${VERSION}`;
const OFFLINE = '/offline.html';

const sw = self as unknown as ServiceWorkerGlobalScope;

sw.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC)
      .then((cache) => cache.add(OFFLINE))
      // the dev server has no offline page: install anyway
      .catch(() => undefined)
      .then(() => sw.skipWaiting()),
  );
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== STATIC).map((k) => caches.delete(k)),
        ),
      )
      .then(() => sw.clients.claim()),
  );
});

const cacheable = (request: Request) =>
  ['script', 'style', 'font', 'image', 'manifest'].includes(
    request.destination,
  );

sw.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== sw.location.origin) return;
  if (url.pathname === '/lambforge-config.json') return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches
          .match(OFFLINE)
          .then((page) => page ?? new Response('Offline', { status: 503 })),
      ),
    );
    return;
  }
  if (!cacheable(request)) return;
  event.respondWith(
    caches.open(STATIC).then((cache) =>
      cache.match(request).then((cached) => {
        const fresh = fetch(request)
          .then((response) => {
            const type = response.headers.get('content-type') ?? '';
            if (response.ok && !type.includes('text/html')) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached ?? Response.error());
        return cached ?? fresh;
      }),
    ),
  );
});

interface PushData {
  title: string;
  body: string;
  link: string;
  tag: string;
  category: string;
}

sw.addEventListener('push', (event) => {
  let data: PushData;
  try {
    data = event.data?.json() as PushData;
  } catch {
    data = {
      title: 'Lambforge starter',
      body: event.data?.text() ?? '',
      link: '/notifications',
      tag: 'push',
      category: 'SYSTEM',
    };
  }
  event.waitUntil(
    sw.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      icon: new URL('./assets/icons/icon-192.png', import.meta.url).href,
      badge: new URL('./assets/icons/badge-96.png', import.meta.url).href,
      data: { link: data.link || '/notifications' },
    }),
  );
});

sw.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = (event.notification.data as { link?: string })?.link ?? '/';
  const target = new URL(link, sw.location.origin).href;
  event.waitUntil(
    sw.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windows) => {
        const open = windows.find(
          (w) => new URL(w.url).origin === sw.location.origin,
        );
        if (open) {
          return open.focus().then((w) => w.navigate(target));
        }
        return sw.clients.openWindow(target);
      }),
  );
});
