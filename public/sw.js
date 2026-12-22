// AppFinance Private Banking - Service Worker v4 (Background Web Push Heads-Up + PWA)
const SW_VERSION = 'v4-headsup';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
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
    vibrate: [200, 80, 200],
    data: {
      url: payload.url || '/',
      tab: payload.tab || 'dashboard',
      title: payload.title || 'AppFinance Banking',
      body: payload.body,
      swVersion: SW_VERSION
    },
    actions: [
      { action: 'open', title: 'Abrir App' }
    ]
  };

  // Exibe a notificação nativa do sistema PRIMEIRO (garante entrega com o app fechado)
  event.waitUntil(
    self.registration
      .showNotification(payload.title || 'AppFinance Banking', options)
      .then(() =>
        self.clients
          .matchAll({ type: 'window', includeUncontrolled: true })
          .then((clients) => {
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
          .catch(() => {})
      )
  );
});

// Se o navegador/FCM rotacionar o token em segundo plano, renova automaticamente
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const key = event.oldSubscription?.options?.applicationServerKey;
        if (!key) return;
        const newSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key
        });
        await fetch('/api/proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'push_subscribe',
            subscription: newSub.toJSON(),
            deviceLabel: 'Android • Auto-Renovado'
          })
        });
      } catch (_) {}
    })()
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
