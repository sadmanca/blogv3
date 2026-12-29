const CACHE = 'sadman-blog-v6'

// Only a tiny shell is pre-cached on install. Pages are cached lazily on
// navigation instead of downloading every route (and megabytes of HTML) on
// first visit, which used to compete with the page's own resources.
const CORE_ASSETS = [
  '/fonts/BricolageGrotesque-latin.woff2',
  '/fonts/InterVariable-latin.woff2',
]

const STATIC_ASSET_RE =
  /\.(?:woff2?|ttf|otf|png|jpe?g|webp|avif|gif|svg|ico|css|js|json|bin)$/i

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      await Promise.allSettled(
        CORE_ASSETS.map(async (url) => {
          const response = await fetch(url)
          if (response.ok) await cache.put(url, response)
        }),
      )
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.enable()
      }
      const cacheNames = await caches.keys()
      await Promise.all(
        cacheNames
          .filter((cacheName) => cacheName !== CACHE)
          .map((cacheName) => caches.delete(cacheName)),
      )
      await self.clients.claim()
    })(),
  )
})

function isPageRequest(request, url) {
  if (request.mode === 'navigate') return true
  const accept = request.headers.get('accept') || ''
  if (accept.includes('text/html')) return true
  // Client-side router fetches send `Accept: */*`; extension-less same-origin
  // GETs are almost always HTML route requests.
  return !STATIC_ASSET_RE.test(url.pathname)
}

// Network-first for pages so deploys are picked up immediately, with a cached
// fallback for offline visits.
async function handlePage(event) {
  const cache = await caches.open(CACHE)
  try {
    const preloaded = await event.preloadResponse
    const response = preloaded || (await fetch(event.request))
    if (response && response.ok && response.type === 'basic') {
      event.waitUntil(cache.put(event.request, response.clone()))
    }
    return response
  } catch {
    const cached = await cache.match(event.request)
    if (cached) return cached
    throw new Error('Offline and not cached')
  }
}

// Cache-first for immutable hashed build assets.
async function cacheFirst(event) {
  const cache = await caches.open(CACHE)
  const cached = await cache.match(event.request)
  if (cached) return cached
  const response = await fetch(event.request)
  if (response.ok) {
    event.waitUntil(cache.put(event.request, response.clone()))
  }
  return response
}

// Stale-while-revalidate for versionless public assets (fonts, images, CSS/JS).
async function staleWhileRevalidate(event) {
  const cache = await caches.open(CACHE)
  const cached = await cache.match(event.request)
  const network = fetch(event.request)
    .then((response) => {
      if (response.ok) {
        event.waitUntil(cache.put(event.request, response.clone()))
      }
      return response
    })
    .catch(() => null)

  if (cached) {
    event.waitUntil(network)
    return cached
  }

  const response = await network
  if (!response) throw new Error('Offline and not cached')
  return response
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return

  const url = new URL(event.request.url)
  if (url.protocol === 'chrome-extension:' || url.origin !== self.location.origin) return

  if (url.pathname.startsWith('/_astro/')) {
    event.respondWith(cacheFirst(event))
    return
  }

  if (isPageRequest(event.request, url)) {
    event.respondWith(handlePage(event))
    return
  }

  if (STATIC_ASSET_RE.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event))
  }
})
