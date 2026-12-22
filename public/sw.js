// AppFinance Banking - Service Worker (Web Push Nativo + PWA)
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'AppFinance Banking',
    body: 'Você tem um novo alerta financeiro pendente.',
    url: '/',
    tag: 'appfinance-alerta'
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
    icon: '/icon.png',
    badge: '/icon.png',
    tag: payload.tag || 'appfinance-alerta',
    renotify: true,
    vibrate: [160, 80, 160],
    data: {
      url: payload.url || '/',
      tab: payload.tab || 'dashboard'
    },
    actions: [
      { action: 'open', title: 'Abrir AppFinance' }
    ]
  };

  event.waitUntil(
    self.registration.showNotification(payload.title || 'AppFinance Banking', options)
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
