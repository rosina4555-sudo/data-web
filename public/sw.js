self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch (_) {
    try { data = { body: event.data ? event.data.text() : '' } } catch (_) {}
  }
  const title = data.title || 'DataPadi'
  const options = {
    body: data.body || 'You have a new notification.',
    icon: data.icon || '/favicon.ico',
    badge: data.badge || '/favicon.ico',
    data: { url: data.url || data.href || '/' },
    tag: data.tag || ('datapadi-' + Date.now()),
    renotify: true,
    requireInteraction: true,
    vibrate: [200, 100, 200, 100, 200],
    timestamp: Date.now(),
    silent: false,
  }

  event.waitUntil(
    self.registration.showNotification(title, options).catch(() => {
      return self.registration.showNotification('DataPadi', { body: options.body })
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = (event.notification.data && (event.notification.data.url || event.notification.data.href)) || '/'
  const url = new URL(target, self.location.origin).href
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          try { client.navigate(url) } catch (_) {}
          return client.focus()
        }
      }
      return clients.openWindow ? clients.openWindow(url) : undefined
    })
  )
})
