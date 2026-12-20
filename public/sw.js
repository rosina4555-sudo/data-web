self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch (_) {}
  const title = data.title || 'DataPadi'
  const options = {
    body: data.body || '',
    icon: '/vite.svg',
    badge: '/vite.svg',
    data: { href: data.href || '#/' },
    tag: data.tag || undefined,
    renotify: !!data.tag,
    requireInteraction: true,
    vibrate: [200, 100, 200],
  }
  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const href = (event.notification.data && event.notification.data.href) || '#/'
  event.waitUntil((async () => {
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of all) {
      if ('focus' in client) {
        await client.focus()
        try { client.navigate(new URL(href, self.registration.scope).href) } catch (_) {}
        return
      }
    }
    if (clients.openWindow) await clients.openWindow(new URL(href, self.registration.scope).href)
  })())
})
