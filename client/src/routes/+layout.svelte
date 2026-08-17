<script lang="ts">
  import '../styles.css'
  import { COMPONENT_TYPES } from '../lib/lookup'

  let { data, children } = $props()
</script>

<svelte:head>
  <title>TI4 Lookup</title>
  <meta
    name="description"
    content="Fast Twilight Imperium 4 component lookup for cards, factions, technologies, planets, and expansions."
  />
</svelte:head>

<div class="shell">
  <aside class="sidebar" aria-label="Component navigation">
    <a class="brand" href="/">
      <span class="brand__mark">TI4</span>
      <span>
        <strong>Lookup</strong>
        <small>{data.meta.cards} visible records</small>
      </span>
    </a>

    <nav class="nav-list">
      {#each COMPONENT_TYPES as type (type.slug)}
        <a href={`/components/${type.slug}`}>{type.shortLabel}</a>
      {/each}
    </nav>
  </aside>

  <div class="workspace">
    <header class="topbar">
      <form class="topbar__search" action="/search" method="get" role="search">
        <input name="q" type="search" placeholder="Search the archives..." aria-label="Search all components" />
        <button type="submit">Search</button>
      </form>
      <a class="topbar__link" href="/components/strategy-cards">Strategy</a>
      <a class="topbar__link" href="/components/planets">Planets</a>
      <a class="topbar__link" href="/components/units">Units</a>
    </header>

    <main class="content">
      {@render children()}
    </main>
  </div>
</div>
