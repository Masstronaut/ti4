import { mount, unmount } from 'svelte'
import { beforeEach, expect, test } from 'vitest'
import TabBar from '../src/lib/ui/TabBar.svelte'
import { appStateUrl } from './stubs/app-state'

let instance: Record<string, unknown> | null = null

function renderTabBar() {
  const target = document.createElement('div')
  document.body.appendChild(target)
  // @ts-expect-error component typing without generated types
  instance = mount(TabBar, { target })
}

beforeEach(() => {
  if (instance) unmount(instance as never)
  document.body.innerHTML = ''
})

test('renders five tabs with labels and hrefs', () => {
  appStateUrl.current = new URL('http://localhost/')
  renderTabBar()
  const links = [...document.querySelectorAll('a')]
  expect(links.length).toBe(5)
  expect(links.map((a) => a.textContent?.trim())).toContain('⌕ Search')
})

test('marks the current tab based on page url', () => {
  appStateUrl.current = new URL('http://localhost/now')
  renderTabBar()
  const current = document.querySelector('[aria-current="page"]')
  expect(current?.textContent?.trim()).toBe('⏱ Now')
})
