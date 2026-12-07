/**
 * MongPass service worker — Web Push receiver.
 *
 * Pushes arrive payload-less (see src/lib/push/server.ts): on each
 * push we fetch the caller's badge counts and compose the notification
 * text locally. The fixed `tag` collapses stacked notifications into
 * one, so a burst of orders/messages doesn't spam the shade.
 */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Only handle document navigations. Orders, messages and account data
// continue to use the network and are never written to an offline cache.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  event.respondWith(fetch(request).catch(() => new Response(
    '<!doctype html><html lang="mn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>MongPass</title><main style="max-width:28rem;margin:16vh auto;padding:1.5rem;font:1rem/1.6 system-ui">' +
    '<h1>MongPass</h1><p>Интернэтэд холбогдоод дахин оролдоно уу.</p><a href="">Дахин ачаалах</a></main></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  )));
});

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let title = 'MongPass';
    let body = 'Шинэ мэдэгдэл ирлээ';
    let url = '/notifications';
    try {
      const res = await fetch('/api/me/badges', { credentials: 'include' });
      if (res.ok) {
        const b = await res.json();
        if (b.bizPendingOrders > 0) {
          title = 'Шинэ захиалга';
          body = 'Хүлээгдэж буй ' + b.bizPendingOrders + ' захиалга байна';
          url = '/biz?tab=orders&status=pending';
        } else if (b.chatUnread > 0) {
          title = 'Шинэ мессеж';
          body = 'Уншаагүй ' + b.chatUnread + ' чат байна';
          url = '/chat';
        }
      }
    } catch (e) {
      /* offline / signed out — show the generic text */
    }
    await self.registration.showNotification(title, {
      body,
      icon: '/icons/other.png',
      tag: 'mongpass',
      renotify: true,
      data: { url },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) {
        await w.focus();
        if ('navigate' in w) await w.navigate(url);
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
