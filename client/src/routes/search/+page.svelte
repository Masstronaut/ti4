<script lang="ts">
  import { browser } from '$app/environment'
  import { replaceState } from '$app/navigation'
  import { page } from '$app/state'
  import { tick, untrack } from 'svelte'
  import { exactMatches, filterVisibleForUi, fuzzyMatchesProgressively } from '../../lib/cardSearch'
  import FocusPanel from '../../lib/FocusPanel.svelte'
  import RecordCard from '../../lib/RecordCard.svelte'
  import { EXPANSION_OPTIONS } from '../../lib/lookup'
  import type { SearchableCard } from '../../server/categories'
  import type { ExpansionId } from '../../lib/expansions'

  let { data } = $props<{
    data: {
      cards: SearchableCard[]
      query: string
      includeRetired: boolean
      selectedExpansions: ExpansionId[]
    }
  }>()

  let query = $state(untrack(() => data.query))
  let selectedExpansions = $state<ExpansionId[]>(untrack(() => data.selectedExpansions))
  let includeRetired = $state(untrack(() => data.includeRetired))
  let fuzzyCards = $state<SearchableCard[]>([])
  let fuzzyPending = $state(false)
  let focusedCardId = $state('')
  let searchRun = 0

  const selected = $derived(new Set(selectedExpansions))
  const visibleCards = $derived(filterVisibleForUi(data.cards, selectedExpansions, includeRetired))
  const technologyCards = $derived(visibleCards.filter((card) => card.type === 'technology'))
  const exactCards = $derived(exactMatches(visibleCards, query))
  const focusedCard = $derived(visibleCards.find((card) => card.id === focusedCardId))
  const hasQuery = $derived(query.trim().length > 0)
  const visibleCount = $derived(hasQuery ? exactCards.length + fuzzyCards.length : exactCards.length)

  function toggleExpansion(id: ExpansionId, checked: boolean) {
    selectedExpansions = checked ? [...selectedExpansions, id] : selectedExpansions.filter((selectedId) => selectedId !== id)
  }

  async function selectCard(card: SearchableCard) {
    focusedCardId = card.id
    if (!browser) return
    await tick()
    const focusPanel = document.getElementById('focused-component')
    focusPanel?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    focusPanel?.focus({ preventScroll: true })
  }

  function dismissFocus() {
    focusedCardId = ''
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') dismissFocus()
  }

  function syncUrl() {
    if (!browser) return
    const params = new URLSearchParams()
    if (query.trim()) params.set('q', query.trim())
    if (selectedExpansions.length === 0) {
      params.set('expansions', '')
    } else {
      for (const id of selectedExpansions) params.append('expansions', id)
    }
    if (!includeRetired) params.set('includeRetired', 'false')
    const search = params.toString()
    const target = `${location.pathname}${search ? `?${search}` : ''}`
    if (`${location.pathname}${location.search}` !== target) replaceState(target, page.state)
  }

  $effect(syncUrl)

  $effect(() => {
    const term = query.trim()
    const cards = visibleCards
    const exactIds = new Set(exactCards.map((card) => card.id))
    const run = ++searchRun
    fuzzyCards = []
    fuzzyPending = Boolean(term)
    if (!term) return

    const timeout = setTimeout(() => {
      void fuzzyMatchesProgressively(cards, term, exactIds, (matches) => {
        if (run === searchRun) fuzzyCards = matches
      }).then((matches) => {
        if (run === searchRun) {
          fuzzyCards = matches
          fuzzyPending = false
        }
      })
    })

    return () => clearTimeout(timeout)
  })
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
  <title>Search · TI4 Lookup</title>
  <meta name="description" content="Search all visible Twilight Imperium 4 components." />
</svelte:head>

<section class="search-head">
  <div>
    <p class="eyebrow">Global scan</p>
    <h1 class="page-title">Search all components</h1>
    <p class="muted">FZF-powered lookup across names, rules text, faction names, category terms, and expansion metadata.</p>
  </div>
  <strong class="panel count">{visibleCount} records</strong>
</section>

<form class="search-filters panel" method="get" onsubmit={(event) => event.preventDefault()}>
  <label class="query">
    <span>Search</span>
    <input bind:value={query} name="q" type="search" placeholder="warfare, victory point, jol-nar hero..." />
  </label>
  <fieldset>
    <legend>Expansions</legend>
    {#each EXPANSION_OPTIONS as expansion (expansion.id)}
      <label>
        <input
          type="checkbox"
          name="expansions"
          value={expansion.id}
          checked={selected.has(expansion.id)}
          onchange={(event) => toggleExpansion(expansion.id, event.currentTarget.checked)}
        />
        <span>{expansion.label}</span>
      </label>
    {/each}
  </fieldset>
  <label class="retired">
    <input bind:checked={includeRetired} type="checkbox" name="includeRetired" value="true" />
    <span>Include retired / older omega variants</span>
  </label>
  <div class="actions">
    <a class="button button--secondary" href="/search">Reset</a>
  </div>
</form>

<FocusPanel card={focusedCard} allCards={visibleCards} technologyCards={technologyCards} onDismiss={dismissFocus} onSelect={selectCard} />

{#if hasQuery}
  <section class="match-section" aria-label="Exact substring matches">
    <header class="match-section__head">
      <h2>Exact matches</h2>
      <span>{exactCards.length}</span>
    </header>
    <div class="results">
      {#each exactCards as card (card.id)}
        <RecordCard {card} selected={card.id === focusedCardId} onSelect={selectCard} />
      {/each}
    </div>
  </section>

  <section class="match-section" aria-label="Fuzzy search matches">
    <header class="match-section__head">
      <h2>Fuzzy matches</h2>
      <span>{fuzzyPending ? 'searching' : fuzzyCards.length}</span>
    </header>
    {#if fuzzyPending}
      <p class="empty panel">Scanning fuzzy index...</p>
    {:else}
      <div class="results">
        {#each fuzzyCards as card (card.id)}
          <RecordCard {card} selected={card.id === focusedCardId} onSelect={selectCard} />
        {/each}
      </div>
    {/if}
  </section>
{:else}
  <section class="results" aria-label="Search results">
    {#each exactCards as card (card.id)}
      <RecordCard {card} selected={card.id === focusedCardId} onSelect={selectCard} />
    {/each}
  </section>
{/if}

<style>
  .search-head {
    align-items: end;
    display: flex;
    gap: var(--space-4);
    justify-content: space-between;
    margin-bottom: var(--space-5);
  }

  .count {
    color: var(--color-primary);
    font-family: var(--font-mono);
    padding: var(--space-4);
  }

  .search-filters {
    display: grid;
    gap: var(--space-3);
    margin-bottom: var(--space-5);
    padding: var(--space-4);
  }

  .query {
    display: grid;
    gap: var(--space-2);
  }

  .query span,
  fieldset legend {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    text-transform: uppercase;
  }

  fieldset {
    border: var(--border-thin);
    border-radius: var(--radius-md);
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: var(--space-3);
  }

  fieldset label,
  .retired {
    align-items: center;
    color: var(--color-text-muted);
    display: inline-flex;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }

  fieldset input,
  .retired input {
    height: var(--control-height-sm);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .button--secondary {
    background: var(--color-bg-muted);
    color: var(--color-text);
  }

  .results {
    display: grid;
    gap: var(--space-3);
    grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--card-min)), 1fr));
  }

  .match-section {
    display: grid;
    gap: var(--space-3);
    margin-bottom: var(--space-5);
  }

  .match-section__head {
    align-items: center;
    display: flex;
    gap: var(--space-3);
    justify-content: space-between;
  }

  .match-section__head h2 {
    font-size: var(--text-lg);
    margin: 0;
  }

  .match-section__head span {
    color: var(--color-primary);
    font-family: var(--font-mono);
    font-size: var(--text-sm);
  }

  .empty {
    color: var(--color-text-muted);
    padding: var(--space-4);
  }

  @media (max-width: 860px) {
    .search-head {
      align-items: stretch;
      flex-direction: column;
    }
  }
</style>
