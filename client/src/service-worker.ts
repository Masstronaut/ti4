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

export const SHELL_CACHE = `shell-${version}`
export const DATA_CACHE = `data-${version}`
export const MEDIA_CACHE = 'media-v1'
export const OFFLINE_URL = '/offline'

export function dataFilesToPrecache(allFiles: string[]): string[] {
  return allFiles.filter((file) => file.endsWith('.csv') || file === '/manifest.webmanifest')
}

export const PRECACHE_DATA = dataFilesToPrecache(files)
export const PRECACHE_SHELL = [...build, '/', OFFLINE_URL, '/icons/icon-192.png']

export function isMedia(pathname: string): boolean {
  return /\.(png|jpg|jpeg|webp|avif|svg|gif|ico|woff2?)$/i.test(pathname)
}

/** Cache.add is missing in Chromium, so fetch-and-put explicitly. */
async function addTo(cache: Cache, url: string): Promise<void> {
  try {
    const response = await fetch(url)
    if (response.ok) await cache.put(url, response)
  } catch {
    // Tolerate individual misses so one failure cannot abort the whole install.
  }
}

export async function precache(): Promise<void> {
  const shell = await caches.open(SHELL_CACHE)
  const data = await caches.open(DATA_CACHE)
  await Promise.all([
    ...PRECACHE_SHELL.map((url) => addTo(shell, url)),
    ...PRECACHE_DATA.map((url) => addTo(data, url)),
  ])
}

export async function dropStaleCaches(): Promise<void> {
  const keep = new Set([SHELL_CACHE, DATA_CACHE, MEDIA_CACHE])
  const keys = await caches.keys()
  await Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key)))
}

/** Immutable build output: the URL changes when the content changes. */
export async function cacheFirst(request: Request, cacheName: string): Promise<Response> {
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
export async function staleWhileRevalidate(request: Request, cacheName: string): Promise<Response> {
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
export async function navigate(request: Request): Promise<Response> {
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

export type FetchStrategy =
  | { kind: 'navigate' }
  | { kind: 'cache-first'; cacheName: string }
  | { kind: 'stale-while-revalidate'; cacheName: string }

export function strategyFor(
  method: string,
  mode: string,
  url: URL,
  origin?: string,
): FetchStrategy | undefined {
  if (method !== 'GET') return undefined
  if (origin !== undefined && url.origin !== origin) return undefined
  if (mode === 'navigate') return { kind: 'navigate' }
  if (build.includes(url.pathname)) return { kind: 'cache-first', cacheName: SHELL_CACHE }
  if (url.pathname.endsWith('.csv') || url.pathname === '/manifest.webmanifest') {
    return { kind: 'stale-while-revalidate', cacheName: DATA_CACHE }
  }
  if (isMedia(url.pathname)) return { kind: 'stale-while-revalidate', cacheName: MEDIA_CACHE }
  return undefined
}

sw.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  const strategy = strategyFor(request.method, request.mode, url, sw.location.origin)
  if (!strategy) return

  if (strategy.kind === 'navigate') {
    event.respondWith(navigate(request))
  } else if (strategy.kind === 'cache-first') {
    event.respondWith(cacheFirst(request, strategy.cacheName))
  } else {
    event.respondWith(staleWhileRevalidate(request, strategy.cacheName))
  }
})

export {}
