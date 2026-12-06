// Slip : rappel du coucher (Web Push). Chargé par le service worker de l'app (vite.config.ts, workbox.importScripts).
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const scope = self.registration.scope;
  event.waitUntil(
    self.registration.showNotification(data.title || 'Slip', {
      body: data.body || 'Bientôt l’heure de dormir.',
      icon: scope + 'icon-192.png',
      badge: scope + 'icon-192.png',
      tag: 'rappel-coucher',
      lang: 'fr',
      data: { url: scope },
    }),
  );
});

// Toucher la notification ouvre Slip (ou revient dessus s'il est déjà ouvert).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow(url);
    }),
  );
});
