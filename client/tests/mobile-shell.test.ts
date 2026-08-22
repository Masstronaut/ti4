import { mount, unmount } from 'svelte'
import { beforeEach, expect, test } from 'vitest'
import TabBar from '../src/lib/ui/TabBar.svelte'
import HomePage from '../src/routes/+page.svelte'
import stylesCss from '../src/styles.css?raw'
import appHtml from '../src/app.html?raw'
import { appStateUrl } from './stubs/app-state'

let instance: Record<string, unknown> | null = null

function mountComponent(component: unknown, props?: Record<string, unknown>): HTMLElement {
  const target = document.createElement('div')
  document.body.appendChild(target)
  // @ts-expect-error component typing without generated types
  instance = mount(component, { target, props })
  return target
}

function renderTabBar(pathname: string): HTMLElement {
  appStateUrl.current = new URL(`http://localhost${pathname}`)
  return mountComponent(TabBar)
}

/**
 * Minimal PageData mock: the answer-first DOM order under test lives in the
 * static sections (search form, task grid, browsing links). The spotlight
 * section only renders card lists, so an empty array keeps the mount honest
 * without dragging fixture data into this shell test.
 */
function renderHomePage(): HTMLElement {
  return mountComponent(HomePage, { data: { spotlight: [] } })
}

function normalizedText(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

/** Body of every @media rule whose condition matches `condition`. */
function mediaBlocks(css: string, condition: RegExp): string[] {
  const blocks: string[] = []
  const header = /@media[^{]*\{/g
  let match: RegExpExecArray | null
  while ((match = header.exec(css))) {
    if (!condition.test(match[0])) continue
    let depth = 1
    let end = match.index + match[0].length
    while (end < css.length && depth > 0) {
      const char = css[end]
      if (char === '{') depth++
      else if (char === '}') depth--
      end++
    }
    blocks.push(css.slice(match.index + match[0].length, end - 1))
  }
  return blocks
}

/** Declaration body of the first rule whose selector list matches `selector`. */
function findRuleBody(css: string, selector: RegExp): string | undefined {
  const rule = /([^{}@][^{}]*)\{([^}]*)\}/g
  let match: RegExpExecArray | null
  while ((match = rule.exec(css))) {
    if (selector.test(match[1])) return match[2]
  }
  return undefined
}

function customProperty(css: string, name: string): string | undefined {
  return css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1]?.trim()
}

function remValue(css: string, declaration: RegExp): number | undefined {
  const rem = css.match(declaration)?.[1]
  return rem === undefined ? undefined : Number.parseFloat(rem)
}

beforeEach(() => {
  if (instance) unmount(instance as never)
  instance = null
  document.body.innerHTML = ''
})

test('bottom tab bar shows Search, Now, Game, Map, Home in order', () => {
  const target = renderTabBar('/')
  const links = Array.from(target.querySelectorAll('nav[aria-label="Primary"] a'))
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    '/search',
    '/now',
    '/game',
    '/map',
    '/',
  ])
  expect(links.map((link) => normalizedText(link))).toEqual([
    '⌕ Search',
    '⏱ Now',
    '◆ Game',
    '⬡ Map',
    '☰ Home',
  ])
})

test.each([
  ['/objectives', 'Game'],
  ['/objectives/stage-2', 'Game'],
  ['/combat', 'Game'],
  ['/explore/deck', 'Game'],
])('owned prefix %s keeps the %s tab current', (pathname, label) => {
  const target = renderTabBar(pathname)
  const currents = Array.from(target.querySelectorAll('[aria-current="page"]'))
  expect(currents).toHaveLength(1)
  expect(normalizedText(currents[0])).toContain(label)
})

test.each([
  ['/components', 'Search'],
  ['/components/units', 'Search'],
])('owned prefix %s keeps the %s tab current', (pathname, label) => {
  const target = renderTabBar(pathname)
  const currents = Array.from(target.querySelectorAll('[aria-current="page"]'))
  expect(currents).toHaveLength(1)
  expect(normalizedText(currents[0])).toContain(label)
})

test('nested game paths like /game/faction/saar keep Game current without stealing Home', () => {
  const target = renderTabBar('/game/faction/saar')
  const currents = Array.from(target.querySelectorAll('[aria-current="page"]'))
  expect(currents).toHaveLength(1)
  expect(normalizedText(currents[0])).toBe('◆ Game')
})

test('Home is current only on the exact root route', () => {
  expect(normalizedText(renderTabBar('/').querySelector('[aria-current="page"]'))).toContain('Home')
  const target = renderTabBar('/now')
  const homeLink = Array.from(target.querySelectorAll('a')).find((link) =>
    link.getAttribute('href')?.startsWith('/'),
  )
  expect(homeLink?.hasAttribute('aria-current')).toBe(false)
})

test('current tab indicator is not color-only: aria-current state drives label and glyph styling', () => {
  const target = renderTabBar('/now')
  const current = target.querySelector('[aria-current="page"]')
  expect(current).toBeTruthy()
  // Label and glyph stay present and readable; emphasis hooks off the state attribute.
  expect(normalizedText(current)).toBe('⏱ Now')
  expect(current?.querySelector('.tabbar__glyph')).toBeTruthy()
  expect(stylesCss).toMatch(/\.tabbar__item\[aria-current='page'\]/)
})

test('styles.css defines safe-area inset tokens for all four edges', () => {
  for (const edge of ['top', 'bottom', 'left', 'right']) {
    expect(stylesCss).toMatch(
      new RegExp(`--safe-${edge}:\\s*env\\(safe-area-inset-${edge}`),
    )
  }
})

test('tap-target token is at least 2.75rem and applied to controls and navigation', () => {
  expect(remValue(stylesCss, /--tap-target:\s*([\d.]+)rem/)).toBeGreaterThanOrEqual(2.75)

  // Navigation links honor the tap target directly...
  const navRule = findRuleBody(stylesCss, /\.nav-list a|\.topbar__link/)
  expect(navRule).toMatch(/min-height:\s*var\(--tap-target\)/)

  // ...the bottom bar exceeds it...
  expect(findRuleBody(stylesCss, /\.tabbar__item/)).toMatch(
    /min-height:\s*var\(--tabbar-height\)/,
  )
  expect(remValue(stylesCss, /--tabbar-height:\s*([\d.]+)rem/)).toBeGreaterThanOrEqual(2.75)

  // ...and buttons/inputs inherit it through control heights on mobile.
  const mobileBlocks = mediaBlocks(stylesCss, /max-width/)
  expect(mobileBlocks.some((block) => /--control-height:\s*var\(--tap-target\)/.test(block))).toBe(
    true,
  )
})

test('mobile inputs use a 16px font-size inside a max-width media query to stop iOS zoom-on-focus', () => {
  const mobileBlocks = mediaBlocks(stylesCss, /max-width/)
  const zoomGuard = mobileBlocks.find(
    (block) => /(^|[,\s])input\s*,/.test(block) && /font-size:\s*16px/.test(block),
  )
  expect(zoomGuard).toBeTruthy()
})

test('app.html requests the full device viewport with viewport-fit=cover', () => {
  const metaTag = appHtml.match(/<meta\b[^>]*>/g)?.find((tag) => tag.includes('name="viewport"'))
  const content = metaTag?.match(/content="([^"]+)"/)?.[1]
  expect(content).toContain('width=device-width')
  expect(content).toContain('viewport-fit=cover')
})

test('shell sizing uses dynamic viewport height (100dvh)', () => {
  const shellRule = findRuleBody(stylesCss, /\.shell/)
  expect(shellRule).toMatch(/min-height:\s*100dvh/)
})

test('styles.css guards motion behind prefers-reduced-motion', () => {
  const guards = mediaBlocks(stylesCss, /prefers-reduced-motion:\s*reduce/)
  expect(guards.length).toBeGreaterThan(0)
  const guard = guards.join('\n')
  expect(guard).toMatch(/animation-duration:/)
  expect(guard).toMatch(/transition-duration:/)
})

test('desktop enhancement layer is keyed to the 60rem breakpoint', () => {
  expect(stylesCss).toMatch(/@media\s*\(\s*min-width:\s*60rem\s*\)/)
  expect(customProperty(stylesCss, 'breakpoint-desktop')).toBe('60rem')
})

test('home is answer-first: search entry before task grid before browsing links', () => {
  const target = renderHomePage()
  const searchForm = target.querySelector('form[role="search"] input')
  const taskGrid = target.querySelector('[aria-label="During the game"]')
  const browsing = target.querySelector('section[aria-label="Component types"]')
  expect(searchForm).toBeTruthy()
  expect(taskGrid).toBeTruthy()
  expect(browsing).toBeTruthy()
  expect(searchForm!.compareDocumentPosition(taskGrid!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(taskGrid!.compareDocumentPosition(browsing!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

  // The very first input on home is the global search field.
  expect(target.querySelector('input')).toBe(searchForm)
})
