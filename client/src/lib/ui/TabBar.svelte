<script lang="ts">
  import { page } from '$app/state'

  interface Tab {
    href: string
    label: string
    glyph: string
    /** Extra path prefixes that should keep this tab marked current. */
    owns?: string[]
  }

  const TABS: Tab[] = [
    { href: '/search', label: 'Search', glyph: '⌕', owns: ['/components'] },
    { href: '/now', label: 'Now', glyph: '⏱' },
    { href: '/game', label: 'Game', glyph: '◆', owns: ['/objectives', '/combat', '/explore'] },
    { href: '/map', label: 'Map', glyph: '⬡' },
    { href: '/', label: 'Home', glyph: '☰' },
  ]

  function isCurrent(tab: Tab, pathname: string): boolean {
    if (tab.href === '/') return pathname === '/'
    if (pathname === tab.href || pathname.startsWith(`${tab.href}/`)) return true
    return (tab.owns ?? []).some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  }
</script>

<nav class="tabbar" aria-label="Primary">
  {#each TABS as tab (tab.href)}
    <a
      class="tabbar__item"
      href={tab.href}
      aria-current={isCurrent(tab, page.url.pathname) ? 'page' : undefined}
    >
      <span class="tabbar__glyph" aria-hidden="true">{tab.glyph}</span>
      <span class="tabbar__label">{tab.label}</span>
    </a>
  {/each}
</nav>
