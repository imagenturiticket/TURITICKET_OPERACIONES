// Service worker de la app de Operaciones: muestra las notificaciones.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))

self.addEventListener('push', e => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { titulo: 'Turiticket', texto: e.data ? e.data.text() : '' } }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Operaciones Turiticket', {
    body: d.texto || '',
    icon: '/iconos/operaciones-192.png',
    badge: '/iconos/operaciones-192.png',
    data: { url: d.url || '/' },
    tag: d.tag || undefined,
  }))
})

self.addEventListener('notificationclick', e => {
  e.notification.close()
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const v of ventanas) { if (v.url.startsWith(self.location.origin)) { await v.focus(); return v.navigate(url) } }
    return self.clients.openWindow(url)
  })())
})
