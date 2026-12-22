// AppFinance Private Banking - Service Worker (Web Push Heads-Up + PWA)
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'AppFinance Banking',
    body: 'Você tem uma nova atualização financeira.',
    url: '/',
    tag: `appfinance-${Date.now()}`,
    timestamp: Date.now()
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch (_) {
    try {
      payload.body = event.data ? event.data.text() : payload.body;
    } catch (__) {}
  }

  const options = {
    body: payload.body,
    icon: '/icon-192.png',
    badge: '/icon-badge.png',
    tag: payload.tag || `appfinance-${Date.now()}`,
    renotify: true,
    silent: false,
    requireInteraction: false,
    timestamp: payload.timestamp || Date.now(),
    vibrate: [180, 70, 180],
    data: {
      url: payload.url || '/',
      tab: payload.tab || 'dashboard',
      title: payload.title || 'AppFinance Banking',
      body: payload.body
    },
    actions: [
      { action: 'open', title: 'Ver no App' }
    ]
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title || 'AppFinance Banking', options),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) => {
          try {
            client.postMessage({
              type: 'APPFINANCE_PUSH_BANNER',
              payload: {
                title: payload.title || 'AppFinance Banking',
                body: payload.body,
                url: payload.url || '/',
                timestamp: options.timestamp
              }
            });
          } catch (_) {}
        });
      })
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
