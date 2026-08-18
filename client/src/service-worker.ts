/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />

import { build, files, version } from '$service-worker'

/**
 * Offline-first caching for the companion app.
 *
 * Install payload is deliberate rather than exhaustive: the app shell and the
 * reference CSVs are precached because every lookup needs them, while the ~80
 * faction images are cached on first use so the initial install stays small.
 */

const sw = self as unknown as ServiceWorkerGlobalScope

const SHELL_CACHE = `shell-${version}`
const DATA_CACHE = `data-${version}`
const MEDIA_CACHE = 'media-v1'
const OFFLINE_URL = '/offline'

const PRECACHE_DATA = files.filter((file) => file.endsWith('.csv') || file === '/manifest.webmanifest')
const PRECACHE_SHELL = [...build, '/', OFFLINE_URL, '/icons/icon-192.png']

function isMedia(pathname: string): boolean {
  return /\.(png|jpg|jpeg|webp|avif|svg|gif|ico|woff2?)$/i.test(pathname)
}

async function precache(): Promise<void> {
  const shell = await caches.open(SHELL_CACHE)
  const data = await caches.open(DATA_CACHE)
  // Tolerate individual misses so one 404 cannot abort the whole install.
  await Promise.all([
    ...PRECACHE_SHELL.map((url) => shell.add(url).catch(() => undefined)),
    ...PRECACHE_DATA.map((url) => data.add(url).catch(() => undefined)),
  ])
}

async function dropStaleCaches(): Promise<void> {
  const keep = new Set([SHELL_CACHE, DATA_CACHE, MEDIA_CACHE])
  const keys = await caches.keys()
  await Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key)))
}

/** Immutable build output: the URL changes when the content changes. */
async function cacheFirst(request: Request, cacheName: string): Promise<Response> {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) cache.put(request, response.clone())
  return response
}

/**
 * Reference data and media: serve instantly, refresh quietly. A failed network
 * request must never evict a dataset that was previously working.
 */
async function staleWhileRevalidate(request: Request, cacheName: string): Promise<Response> {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone())
      return response
    })
    .catch(() => undefined)

  if (cached) return cached
  const response = await network
  if (response) return response
  return new Response('Offline and not cached', { status: 504, statusText: 'Offline' })
}

/** Navigations prefer fresh HTML but always have an offline answer. */
async function navigate(request: Request): Promise<Response> {
  try {
    const response = await fetch(request)
    if (response.ok) {
      const cache = await caches.open(SHELL_CACHE)
      cache.put(request, response.clone())
    }
    return response
  } catch {
    const cache = await caches.open(SHELL_CACHE)
    return (await cache.match(request)) ?? (await cache.match(OFFLINE_URL)) ?? (await cache.match('/')) ?? Response.error()
  }
}

sw.addEventListener('install', (event) => {
  event.waitUntil(precache())
})

sw.addEventListener('activate', (event) => {
  event.waitUntil(dropStaleCaches().then(() => sw.clients.claim()))
})

sw.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') sw.skipWaiting()
})

sw.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== sw.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(navigate(request))
    return
  }
  if (build.includes(url.pathname)) {
    event.respondWith(cacheFirst(request, SHELL_CACHE))
    return
  }
  if (url.pathname.endsWith('.csv') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(staleWhileRevalidate(request, DATA_CACHE))
    return
  }
  if (isMedia(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, MEDIA_CACHE))
  }
})

export {}
