import { flushSync, mount, unmount } from 'svelte'
import { afterEach, beforeEach, describe, expect, test, vi, type Mock } from 'vitest'
import appHtml from '../src/app.html?raw'
import PwaBanner from '../src/lib/ui/PwaBanner.svelte'
import { pwa } from '../src/lib/pwa.svelte'
import {
  DATA_CACHE,
  MEDIA_CACHE,
  OFFLINE_URL,
  PRECACHE_DATA,
  PRECACHE_SHELL,
  SHELL_CACHE,
  cacheFirst,
  dataFilesToPrecache,
  dropStaleCaches,
  isMedia,
  navigate,
  precache,
  staleWhileRevalidate,
  strategyFor,
} from '../src/service-worker'

vi.mock('$service-worker', () => ({
  build: [
    '/_app/immutable/entry/start.abc123.js',
    '/_app/immutable/chunks/shared.def456.js',
    '/_app/immutable/chunks/data.789ghi.csv',
  ],
  files: [
    '/manifest.webmanifest',
    '/units.csv',
    '/objectives.csv',
    '/exploration.csv',
    '/factions.csv',
    '/images/arborec.png',
    '/images/jolnar.jpg',
    '/metadata/favicon.png',
  ],
  version: 'sw-test-v9',
}))

vi.mock('$app/environment', () => ({ browser: true }))

interface ManifestIcon {
  src: string
  sizes: string
  type: string
  purpose: string
}

interface Manifest {
  name: string
  short_name: string
  id: string
  start_url: string
  scope: string
  display: string
  background_color: string
  theme_color: string
  icons: ManifestIcon[]
}

const manifest = await fetch('/manifest.webmanifest').then(
  (response) => response.json() as Promise<Manifest>,
)

const abs = (path: string): string => new URL(path, location.origin).href
const localUrl = (path: string): URL => new URL(`http://localhost${path}`)

async function seedCache(name: string, entries: Record<string, string>): Promise<void> {
  const cache = await caches.open(name)
  for (const [path, body] of Object.entries(entries)) {
    await cache.put(abs(path), new Response(body))
  }
}

async function cachedBody(cacheName: string, path: string): Promise<string | undefined> {
  const cache = await caches.open(cacheName)
  const hit = await cache.match(abs(path))
  return hit ? hit.text() : undefined
}

function stubFetch(impl: (url: string) => Promise<Response>): Mock<(input: RequestInfo | URL) => Promise<Response>> {
  const fetchMock = vi.fn((input: RequestInfo | URL): Promise<Response> => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    return impl(new URL(raw, location.origin).href)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function requestedUrls(
  fetchMock: Mock<(input: RequestInfo | URL) => Promise<Response>>,
): string[] {
  return fetchMock.mock.calls.map(([input]) =>
    typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
  )
}

type FakeWorker = EventTarget & { state: string }

function makeFakeWorker(state: string): FakeWorker {
  const worker = new EventTarget() as FakeWorker
  worker.state = state
  return worker
}

const fakeRegistration = {
  waiting: makeFakeWorker('installed') as unknown as ServiceWorker,
  installing: null as unknown as ServiceWorker | null,
  addEventListener: vi.fn<(type: string, listener: () => void) => void>(),
}
const fakeContainer = {
  controller: makeFakeWorker('activated') as unknown as ServiceWorker,
  ready: Promise.resolve(fakeRegistration as unknown as ServiceWorkerRegistration),
}
Object.defineProperty(navigator, 'serviceWorker', {
  configurable: true,
  get: () => fakeContainer,
})

function dispatchInstallPrompt(): { prompt: Mock<() => Promise<void>> } {
  const prompt = vi.fn(() => Promise.resolve())
  const event = Object.assign(new Event('beforeinstallprompt'), {
    prompt,
    userChoice: Promise.resolve({ outcome: 'accepted' as const }),
  })
  window.dispatchEvent(event)
  return { prompt }
}

let instance: Record<string, unknown> | null = null

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
  pwa.offline = false
  pwa.updateReady = false
  pwa.installAvailable = false
  pwa.installed = false
})

afterEach(async () => {
  vi.unstubAllGlobals()
  if (instance) {
    unmount(instance as never)
    instance = null
  }
  await Promise.all(
    [SHELL_CACHE, DATA_CACHE, MEDIA_CACHE, 'shell-sw-test-v8', 'data-sw-test-v8'].map((name) =>
      caches.delete(name),
    ),
  )
})

describe('manifest.webmanifest', () => {
  test('identity, display mode, and colors make it installable', () => {
    expect(manifest.name.trim()).not.toBe('')
    expect(manifest.short_name.trim()).not.toBe('')
    expect(manifest.display).toBe('standalone')
    expect(manifest.scope).toBe('/')
    expect(manifest.start_url.startsWith(manifest.scope)).toBe(true)
    expect(manifest.id).toBe('/')
    for (const color of [manifest.theme_color, manifest.background_color]) {
      expect(color).toMatch(/^#[0-9a-fA-F]{6}$/)
    }
  })

  test('icons cover 192 and 512 with any and maskable variants that exist on disk', async () => {
    const withPurpose = (purpose: string, size: number) =>
      manifest.icons.filter(
        (icon) => icon.purpose.split(' ').includes(purpose) && icon.sizes === `${size}x${size}`,
      )
    for (const size of [192, 512]) {
      expect(withPurpose('any', size)).toHaveLength(1)
      expect(withPurpose('maskable', size)).toHaveLength(1)
    }

    const srcs = manifest.icons.map((icon) => icon.src)
    expect(new Set(srcs).size).toBe(srcs.length)
    for (const icon of manifest.icons) {
      expect(icon.type).toBe('image/png')
      const response = await fetch(abs(icon.src))
      expect(response.ok).toBe(true)
      expect(response.headers.get('content-type')).toContain('image/png')
      const bitmap = await createImageBitmap(await response.blob())
      expect(bitmap.width).toBe(Number.parseInt(icon.sizes, 10))
      expect(bitmap.height).toBe(Number.parseInt(icon.sizes, 10))
      bitmap.close()
    }
  })
})

describe('app.html wiring', () => {
  test('links the manifest and declares the matching theme color', () => {
    const link = appHtml.match(/<link[^>]*rel="manifest"[^>]*>/)?.[0]
    expect(link).toContain('href="/manifest.webmanifest"')
    const theme = appHtml.match(/<meta[^>]*name="theme-color"[^>]*>/)?.[0]
    expect(theme).toContain(`content="${manifest.theme_color}"`)
  })

  test('apple install metas: capability, status bar, title, and touch icon', () => {
    expect(appHtml).toContain('name="apple-mobile-web-app-capable" content="yes"')
    expect(appHtml).toContain('name="apple-mobile-web-app-status-bar-style" content="black-translucent"')
    const title = appHtml.match(/name="apple-mobile-web-app-title" content="([^"]+)"/)?.[1]
    expect(title).toBe(manifest.short_name)
    const touchIcon = appHtml.match(/rel="apple-touch-icon" href="([^"]+)"/)?.[1]
    expect(manifest.icons.some((icon) => icon.src === touchIcon)).toBe(true)
  })

  test('viewport asks for the full device screen with viewport-fit=cover', () => {
    const viewport = appHtml.match(/<meta[^>]*name="viewport"[^>]*>/)?.[0] ?? ''
    expect(viewport).toContain('width=device-width')
    expect(viewport).toContain('viewport-fit=cover')
  })
})

describe('service worker install payload and cache names', () => {
  test('cache names are versioned and the media cache name stays stable', () => {
    expect(SHELL_CACHE).toBe('shell-sw-test-v9')
    expect(DATA_CACHE).toBe('data-sw-test-v9')
    expect(MEDIA_CACHE).toBe('media-v1')
  })

  test('shell precache is the app root, offline fallback, an icon, and build output', () => {
    expect([...PRECACHE_SHELL].sort()).toEqual(
      [
        '/',
        '/offline',
        '/icons/icon-192.png',
        '/_app/immutable/entry/start.abc123.js',
        '/_app/immutable/chunks/shared.def456.js',
        '/_app/immutable/chunks/data.789ghi.csv',
      ].sort(),
    )
  })

  test('data precache is every reference CSV plus the manifest, never faction images', () => {
    expect([...PRECACHE_DATA].sort()).toEqual(
      ['/manifest.webmanifest', '/units.csv', '/objectives.csv', '/exploration.csv', '/factions.csv'].sort(),
    )
    for (const entry of PRECACHE_DATA) {
      expect(isMedia(entry)).toBe(false)
    }
    expect(PRECACHE_SHELL.filter((entry) => isMedia(entry))).toEqual(['/icons/icon-192.png'])
  })

  test('dataFilesToPrecache filters a realistic static file list down to CSVs and manifest', () => {
    const picked = dataFilesToPrecache([
      '/manifest.webmanifest',
      '/units.csv',
      '/images/arborec.png',
      '/svg/map.svg',
      '/metadata/favicon.png',
      '/robots.txt',
      '/sitemap.xml',
    ])
    expect(picked.sort()).toEqual(['/manifest.webmanifest', '/units.csv'].sort())
  })

  test('precache fills shell and data caches and never requests faction imagery', async () => {
    const fetchMock = stubFetch((url) => Promise.resolve(new Response(`body:${url}`)))
    await precache()

    expect(await cachedBody(SHELL_CACHE, '/')).toBe(`body:${abs('/')}`)
    expect(await cachedBody(SHELL_CACHE, '/offline')).toBe(`body:${abs('/offline')}`)
    expect(await cachedBody(SHELL_CACHE, '/icons/icon-192.png')).toBeTruthy()
    expect(await cachedBody(SHELL_CACHE, '/_app/immutable/entry/start.abc123.js')).toBeTruthy()
    expect(await cachedBody(DATA_CACHE, '/units.csv')).toBe(`body:${abs('/units.csv')}`)
    expect(await cachedBody(DATA_CACHE, '/manifest.webmanifest')).toBeTruthy()

    expect(requestedUrls(fetchMock).some((url) => url.includes('/images/'))).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(PRECACHE_SHELL.length + PRECACHE_DATA.length)
  })
})

describe('request strategy classification', () => {
  test('navigations are network-first regardless of path', () => {
    expect(strategyFor('GET', 'navigate', localUrl('/'))).toEqual({ kind: 'navigate' })
    expect(strategyFor('GET', 'navigate', localUrl('/units.csv'))).toEqual({ kind: 'navigate' })
    expect(strategyFor('GET', 'navigate', localUrl('/search'))).toEqual({ kind: 'navigate' })
  })

  test('immutable build output is cache-first from the versioned shell cache', () => {
    expect(strategyFor('GET', 'cors', localUrl('/_app/immutable/entry/start.abc123.js'))).toEqual({
      kind: 'cache-first',
      cacheName: SHELL_CACHE,
    })
    expect(strategyFor('GET', 'cors', localUrl('/_app/immutable/chunks/data.789ghi.csv'))).toEqual({
      kind: 'cache-first',
      cacheName: SHELL_CACHE,
    })
  })

  test.each([
    ['/units.csv', DATA_CACHE],
    ['/objectives.csv', DATA_CACHE],
    ['/manifest.webmanifest', DATA_CACHE],
  ])('%s is stale-while-revalidate from the data cache', (path, cacheName) => {
    expect(strategyFor('GET', 'cors', localUrl(path), 'http://localhost')).toEqual({
      kind: 'stale-while-revalidate',
      cacheName,
    })
  })

  test.each([
    '/images/arborec.png',
    '/images/jolnar.jpg',
    '/metadata/favicon.png',
    '/fonts/body.woff',
    '/fonts/body.woff2',
    '/icons/icon-maskable-512.PNG',
  ])('%s is stale-while-revalidate from the stable media cache', (path) => {
    expect(strategyFor('GET', 'cors', localUrl(path), 'http://localhost')).toEqual({
      kind: 'stale-while-revalidate',
      cacheName: 'media-v1',
    })
  })

  test('non-GET, cross-origin, and unclassified requests are left to the network', () => {
    expect(strategyFor('POST', 'cors', localUrl('/units.csv'))).toBeUndefined()
    expect(strategyFor('GET', 'cors', localUrl('/api/session'))).toBeUndefined()
    expect(strategyFor('GET', 'cors', localUrl('/search'))).toBeUndefined()
    expect(strategyFor('GET', 'cors', localUrl('/images/arborec.png'), 'https://cdn.example.com')).toBeUndefined()
  })

  test('media regex judges by extension, case-insensitively', () => {
    for (const path of ['/a.png', '/a.JPG', '/a.jpeg', '/a.webp', '/a.avif', '/a.svg', '/a.gif', '/a.ico', '/a.woff', '/a.woff2']) {
      expect(isMedia(path)).toBe(true)
    }
    for (const path of ['/units.csv', '/manifest.webmanifest', '/api/noext', '/assets/style.css', '/data.json']) {
      expect(isMedia(path)).toBe(false)
    }
  })
})

describe('cache strategies', () => {
  test('cache-first serves immutable output without touching the network', async () => {
    await seedCache(SHELL_CACHE, { '/_app/immutable/entry/start.abc123.js': 'cached-bundle' })
    const fetchMock = stubFetch(() => Promise.reject(new Error('network must not be used')))

    const response = await cacheFirst(new Request(abs('/_app/immutable/entry/start.abc123.js')), SHELL_CACHE)
    expect(await response.text()).toBe('cached-bundle')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('cache-first fetches, returns, and stores immutable output on first use', async () => {
    stubFetch(() => Promise.resolve(new Response('fresh-bundle')))
    const path = '/_app/immutable/chunks/shared.def456.js'

    const response = await cacheFirst(new Request(abs(path)), SHELL_CACHE)
    expect(await response.text()).toBe('fresh-bundle')
    expect(await cachedBody(SHELL_CACHE, path)).toBe('fresh-bundle')
  })

  test('cache-first never stores failed immutable fetches', async () => {
    stubFetch(() => Promise.resolve(new Response('nope', { status: 404 })))
    const path = '/_app/immutable/missing.999.js'

    const response = await cacheFirst(new Request(abs(path)), SHELL_CACHE)
    expect(response.status).toBe(404)
    expect(await cachedBody(SHELL_CACHE, path)).toBeUndefined()
  })

  test('stale-while-revalidate serves cached reference data immediately, network pending', async () => {
    await seedCache(DATA_CACHE, { '/units.csv': 'name,cost\nfighter,1' })
    const fetchMock = stubFetch(() => new Promise<Response>(() => {}))

    const response = await staleWhileRevalidate(new Request(abs('/units.csv')), DATA_CACHE)
    expect(await response.text()).toBe('name,cost\nfighter,1')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test('background revalidation refreshes the cached dataset after a successful response', async () => {
    await seedCache(DATA_CACHE, { '/units.csv': 'old-data' })
    stubFetch(() => Promise.resolve(new Response('fresh-data')))

    const response = await staleWhileRevalidate(new Request(abs('/units.csv')), DATA_CACHE)
    expect(await response.text()).toBe('old-data')
    await vi.waitFor(() => expect(cachedBody(DATA_CACHE, '/units.csv')).resolves.toBe('fresh-data'))
  })

  test('a failed network request never evicts a working cached dataset', async () => {
    await seedCache(DATA_CACHE, { '/exploration.csv': 'deck,card\nfrontier,1' })
    const fetchMock = stubFetch(() => Promise.reject(new TypeError('network down')))

    const response = await staleWhileRevalidate(new Request(abs('/exploration.csv')), DATA_CACHE)
    expect(await response.text()).toBe('deck,card\nfrontier,1')
    await expect(cachedBody(DATA_CACHE, '/exploration.csv')).resolves.toBe('deck,card\nfrontier,1')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test('uncached data on a dead network answers 504 instead of caching garbage', async () => {
    stubFetch(() => Promise.reject(new TypeError('network down')))

    const response = await staleWhileRevalidate(new Request(abs('/objectives.csv')), DATA_CACHE)
    expect(response.status).toBe(504)
    expect(await cachedBody(DATA_CACHE, '/objectives.csv')).toBeUndefined()
  })

  test('successful navigations come from the network and warm the shell cache', async () => {
    stubFetch(() => Promise.resolve(new Response('<html>fresh</html>')))

    const response = await navigate(new Request(abs('/now')))
    expect(await response.text()).toBe('<html>fresh</html>')
    expect(await cachedBody(SHELL_CACHE, '/now')).toBe('<html>fresh</html>')
  })

  test('offline navigations fall back to the cached copy of the same route', async () => {
    await seedCache(SHELL_CACHE, { '/now': '<html>cached-now</html>' })
    stubFetch(() => Promise.reject(new TypeError('offline')))

    const response = await navigate(new Request(abs('/now')))
    expect(await response.text()).toBe('<html>cached-now</html>')
  })

  test('uncached offline navigations fall back to the /offline shell route', async () => {
    await seedCache(SHELL_CACHE, { [OFFLINE_URL]: '<html>offline shell</html>' })
    stubFetch(() => Promise.reject(new TypeError('offline')))

    const response = await navigate(new Request(abs('/game/deep/route')))
    expect(await response.text()).toBe('<html>offline shell</html>')
  })

  test('with nothing cached the navigation fails loudly but safely', async () => {
    stubFetch(() => Promise.reject(new TypeError('offline')))

    const response = await navigate(new Request(abs('/never-seen')))
    expect(response.status).toBe(0)
  })

  test('error responses pass through but are never cached as navigations', async () => {
    stubFetch(() => Promise.resolve(new Response('boom', { status: 500 })))

    const response = await navigate(new Request(abs('/broken')))
    expect(response.status).toBe(500)
    expect(await cachedBody(SHELL_CACHE, '/broken')).toBeUndefined()
  })
})

describe('activation', () => {
  test('stale caches from older versions are dropped, the current set survives', async () => {
    await seedCache('shell-sw-test-v8', { '/old': 'old' })
    await seedCache('data-sw-test-v8', { '/old.csv': 'old' })
    await seedCache(SHELL_CACHE, { '/current': 'current' })
    await seedCache(DATA_CACHE, { '/units.csv': 'current' })
    await seedCache(MEDIA_CACHE, { '/images/arborec.png': 'current' })

    await dropStaleCaches()

    const keys = await caches.keys()
    expect(keys).toEqual(expect.arrayContaining([SHELL_CACHE, DATA_CACHE, MEDIA_CACHE]))
    expect(keys).not.toContain('shell-sw-test-v8')
    expect(keys).not.toContain('data-sw-test-v8')
  })
})

describe('pwa state', () => {
  test('start wires offline tracking and surfaces a waiting service worker update', async () => {
    expect(pwa.offline).toBe(false)
    pwa.start()

    await vi.waitFor(() => expect(pwa.updateReady).toBe(true))

    window.dispatchEvent(new Event('offline'))
    expect(pwa.offline).toBe(true)
    window.dispatchEvent(new Event('online'))
    expect(pwa.offline).toBe(false)
  })

  test('a newly installed worker flips update-ready through statechange', async () => {
    await vi.waitFor(() =>
      expect(fakeRegistration.addEventListener.mock.calls.some(([type]) => type === 'updatefound')).toBe(true),
    )
    pwa.updateReady = false

    const updateFound = fakeRegistration.addEventListener.mock.calls.find(
      ([type]) => type === 'updatefound',
    )?.[1]
    expect(updateFound).toBeTypeOf('function')
    const installing = makeFakeWorker('installing')
    fakeRegistration.installing = installing as unknown as ServiceWorker

    updateFound!()
    expect(pwa.updateReady).toBe(false)

    installing.state = 'installed'
    installing.dispatchEvent(new Event('statechange'))
    expect(pwa.updateReady).toBe(true)
  })

  test('beforeinstallprompt offers install; dismissal persists; appinstalled clears it', () => {
    dispatchInstallPrompt()
    expect(pwa.installAvailable).toBe(true)

    pwa.dismissInstall()
    expect(pwa.installAvailable).toBe(false)
    expect(localStorage.getItem('ti4lookup:install-dismissed')).toBe('true')

    dispatchInstallPrompt()
    expect(pwa.installAvailable).toBe(false)

    localStorage.removeItem('ti4lookup:install-dismissed')
    dispatchInstallPrompt()
    expect(pwa.installAvailable).toBe(true)

    window.dispatchEvent(new Event('appinstalled'))
    expect(pwa.installed).toBe(true)
    expect(pwa.installAvailable).toBe(false)
  })

  test('install() consumes the captured prompt event', async () => {
    const { prompt } = dispatchInstallPrompt()
    expect(pwa.installAvailable).toBe(true)

    await pwa.install()

    expect(prompt).toHaveBeenCalledTimes(1)
    expect(pwa.installAvailable).toBe(false)
  })
})

describe('PwaBanner', () => {
  function mountBanner(): HTMLElement {
    const target = document.createElement('div')
    document.body.appendChild(target)
    instance = mount(PwaBanner, { target }) as never
    return target
  }

  test('renders nothing while offline, updates, and install are all idle', () => {
    const target = mountBanner()
    expect(target.querySelector('[role="status"]')).toBeNull()
  })

  test('announces offline mode politely without blocking anything', () => {
    pwa.offline = true
    const target = mountBanner()

    const banner = target.querySelector('[role="status"]')
    expect(banner?.getAttribute('aria-live')).toBe('polite')
    expect(banner?.textContent).toContain('Offline')
    expect(target.querySelectorAll('button')).toHaveLength(0)
  })

  test('offers a reload when an update is waiting, wired to applyUpdate', () => {
    pwa.updateReady = true
    const applyUpdate = vi.spyOn(pwa, 'applyUpdate').mockImplementation(() => {})
    const target = mountBanner()

    const reload = Array.from(target.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Reload',
    )
    expect(reload).toBeTruthy()
    expect(target.textContent).toContain('Update ready')

    reload?.click()
    flushSync()
    expect(applyUpdate).toHaveBeenCalledTimes(1)
    applyUpdate.mockRestore()
  })

  test('install hint is dismissible and the dismissal persists', () => {
    pwa.installAvailable = true
    const target = mountBanner()

    expect(target.textContent).toContain('Add to your home screen')
    const labels = Array.from(target.querySelectorAll('button')).map((b) => b.textContent?.trim())
    expect(labels).toContain('Install')
    expect(labels).toContain('Not now')

    const dismiss = Array.from(target.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Not now',
    )
    dismiss?.click()
    flushSync()

    expect(target.querySelector('[role="status"]')).toBeNull()
    expect(localStorage.getItem('ti4lookup:install-dismissed')).toBe('true')
    expect(pwa.installAvailable).toBe(false)
  })
})
