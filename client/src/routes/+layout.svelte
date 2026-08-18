<script lang="ts">
  import '../styles.css'
  import { onMount, type Snippet } from 'svelte'
  import { COMPONENT_TYPES } from '../lib/lookup'
  import PwaBanner from '../lib/ui/PwaBanner.svelte'
  import TabBar from '../lib/ui/TabBar.svelte'
  import { sessionStore } from '../lib/session/store.svelte'
  import type { LayoutData } from './$types'

  let { data, children }: { data: LayoutData; children: Snippet } = $props()

  onMount(() => sessionStore.init())

  const activeGame = $derived(sessionStore.session)
  const localFactionId = $derived(activeGame?.players.find((player) => player.isLocal)?.factionId)

  function factionName(id: string | undefined): string | undefined {
    if (!id) return undefined
    return data.factions.find((faction) => faction.id === id)?.name ?? id
  }
</script>

<svelte:head>
  <title>TI4 Lookup</title>
  <meta
    name="description"
    content="Fast offline Twilight Imperium 4 companion: component lookup, faction reference, exploration odds, combat estimates, objectives, map, and bookkeeping reminders."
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

    <nav class="nav-list" aria-label="Companion">
      <a href="/now">Now</a>
      <a href="/game">Game</a>
      <a href="/map">Map</a>
      <a href="/explore">Explore</a>
      <a href="/objectives">Objectives</a>
      <a href="/combat">Combat</a>
    </nav>

    <nav class="nav-list" aria-label="Components">
      {#each COMPONENT_TYPES as type (type.slug)}
        <a href={`/components/${type.slug}`}>{type.shortLabel}</a>
      {/each}
    </nav>
  </aside>

  <div class="workspace">
    <header class="topbar">
      <a class="topbar__home" href="/" aria-label="TI4 Lookup home">TI4</a>
      <form class="topbar__search" action="/search" method="get" role="search">
        <input
          name="q"
          type="search"
          placeholder="Search the archives…"
          aria-label="Search all components"
          enterkeyhint="search"
        />
        <button type="submit">Go</button>
      </form>
      <a class="topbar__link" href="/components/strategy-cards">Strategy</a>
      <a class="topbar__link" href="/components/units">Units</a>
    </header>

    {#if activeGame}
      <div class="context-strip" aria-label="Current game">
        <a class="chip" href="/game">{activeGame.name}</a>
        {#if localFactionId}
          <a class="chip" href={`/game/faction/${localFactionId}`} aria-current="true">
            You: {factionName(localFactionId)}
          </a>
        {/if}
        {#if activeGame.round !== undefined}
          <span class="chip">Round {activeGame.round}</span>
        {/if}
        {#each activeGame.players.filter((player) => !player.isLocal && player.factionId) as player (player.id)}
          <a class="chip" href={`/game/faction/${player.factionId}`}>{factionName(player.factionId)}</a>
        {/each}
      </div>
    {/if}

    <main class="content">
      <PwaBanner />
      {@render children()}
    </main>
  </div>
</div>

<TabBar />

<style>
  .topbar__home {
    align-items: center;
    background: var(--color-primary);
    border-radius: var(--radius-sm);
    color: var(--color-text-inverse);
    display: inline-flex;
    flex: 0 0 auto;
    font-family: var(--font-mono);
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
    height: var(--control-height-sm);
    padding: 0 var(--space-2);
  }

  .context-strip {
    padding: var(--space-2) var(--layout-gutter) 0;
  }

  @media (min-width: 60rem) {
    .topbar__home {
      display: none;
    }
  }
</style>
