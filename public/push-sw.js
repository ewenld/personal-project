// Slip : rappels du soir et du matin, commentaires (Web Push). Chargé par le service worker de l'app (vite.config.ts, workbox.importScripts).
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
      body: data.body || '',
      icon: scope + 'icon-192.png',
      badge: scope + 'icon-192.png',
      tag: data.tag ? data.tag : data.path ? 'rappel-matin' : 'rappel-soir',
      lang: 'fr',
      data: { path: data.path || '' },
    }),
  );
});

// Toucher la notification ouvre Slip (ou revient dessus s'il est déjà ouvert). Celle du matin
// (path « ?nuit=1 ») ouvre directement la saisie de la nuit, celle d'un commentaire (path « ?fil=<jour> », et
// « &de=<id> » pour la nuit d'un ami) la discussion.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.path) || '';
  const scope = self.registration.scope;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          const fil = /^\?fil=(\d+)(?:&de=([\w-]+))?$/.exec(path);
          if (fil) c.postMessage({ slip: 'fil', day: Number(fil[1]), owner: fil[2] || null });
          else if (path) c.postMessage({ slip: 'saisie' });
          return c.focus();
        }
      }
      return self.clients.openWindow(scope + path);
    }),
  );
});
