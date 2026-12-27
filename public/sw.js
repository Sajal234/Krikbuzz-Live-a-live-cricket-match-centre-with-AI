const SHELL_CACHE = 'krikbuzz-shell-v3'
const SCORE_CACHE = 'krikbuzz-score-v1'
const APP_FILES = ['/', '/index.html', '/manifest.webmanifest', '/pwa-icon.svg', '/favicon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(APP_FILES)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys()
    await Promise.all(cacheNames
      .filter((name) => name.startsWith('krikbuzz-') && ![SHELL_CACHE, SCORE_CACHE].includes(name))
      .map((name) => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (self.location.hostname === 'localhost' && self.location.port === '5173') {
    event.respondWith(fetch(request))
    return
  }

  if (url.pathname === '/api/matches') {
    event.respondWith((async () => {
      const cache = await caches.open(SCORE_CACHE)
      try {
        const response = await fetch(request)
        if (response.ok) await cache.put(request, response.clone())
        return response
      } catch {
        return await cache.match(request) || new Response(JSON.stringify({ matches: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'X-Krikbuzz-Offline': 'empty' },
        })
      }
    })())
    return
  }

  // Only the match response is an offline API snapshot. Live endpoints such
  // as leaderboard, balls, chat, and predictions must always reach the server.
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request))
    return
  }

  if (url.origin !== self.location.origin) return
  event.respondWith((async () => {
    if (request.mode === 'navigate') {
      try {
        const response = await fetch(request)
        if (response.ok) {
          const cache = await caches.open(SHELL_CACHE)
          await cache.put('/index.html', response.clone())
        }
        return response
      } catch {
        return await caches.match('/index.html') || await caches.match('/')
      }
    }

    const cached = await caches.match(request)
    if (cached) return cached
    try {
      const response = await fetch(request)
      if (response.ok) {
        const cache = await caches.open(SHELL_CACHE)
        await cache.put(request, response.clone())
      }
      return response
    } catch {
      return new Response('', { status: 503, statusText: 'Offline' })
    }
  })())
})
