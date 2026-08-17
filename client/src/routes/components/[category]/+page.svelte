<script lang="ts">
  import { browser } from '$app/environment'
  import { replaceState } from '$app/navigation'
  import { page } from '$app/state'
  import { tick, untrack } from 'svelte'
  import { exactMatches, filterByFaction, filterVisibleForUi, fuzzyMatchesProgressively } from '../../../lib/cardSearch'
  import FocusPanel from '../../../lib/FocusPanel.svelte'
  import RecordCard from '../../../lib/RecordCard.svelte'
  import TechnologyBoard from '../../../lib/TechnologyBoard.svelte'
  import { EXPANSION_OPTIONS, applyFacetSelections, findComponentType, type ComponentTypeView } from '../../../lib/lookup'
  import type { SearchableCard } from '../../../server/categories'
  import type { ExpansionId } from '../../../lib/expansions'

  let { data } = $props<{
    data: {
      componentType: ComponentTypeView
      cards: SearchableCard[]
      allCards: SearchableCard[]
      baseCount: number
      facets: Array<{ key: string; label: string; selected: string; options: string[] }>
      query: string
      factionId: string
      selectedExpansions: ExpansionId[] | undefined
      includeRetired: boolean
    }
  }>()

  let query = $state(untrack(() => data.query))
  let factionId = $state(untrack(() => data.factionId))
  let selectedExpansions = $state<ExpansionId[]>(untrack(() => data.selectedExpansions ?? []))
  let includeRetired = $state(untrack(() => data.includeRetired))
  let facetSelections = $state<Record<string, string>>(
    untrack(() => Object.fromEntries(data.facets.map((facet: { key: string; selected: string }) => [facet.key, facet.selected]))),
  )
  let fuzzyCards = $state<SearchableCard[]>([])
  let fuzzyPending = $state(false)
  let focusedCardId = $state('')
  let searchRun = 0

  const componentType = $derived(findComponentType(data.componentType.slug))
  const selected = $derived(new Set(selectedExpansions))
  const visibleCards = $derived(filterVisibleForUi(data.cards, selectedExpansions, includeRetired))
  const allVisibleCards = $derived(filterVisibleForUi(data.allCards, selectedExpansions, includeRetired))
  const technologyCards = $derived(allVisibleCards.filter((card) => card.type === 'technology'))
  const filteredCards = $derived(
    componentType ? applyFacetSelections(filterByFaction(visibleCards, factionId), componentType, facetSelections) : visibleCards,
  )
  const exactCards = $derived(exactMatches(filteredCards, query))
  const focusedCard = $derived(allVisibleCards.find((card) => card.id === focusedCardId))
  const isTechnologyRoute = $derived(data.componentType.slug === 'technologies')
  const hasQuery = $derived(query.trim().length > 0)
  const visibleCount = $derived(hasQuery ? exactCards.length + fuzzyCards.length : exactCards.length)

  function toggleExpansion(id: ExpansionId, checked: boolean) {
    selectedExpansions = checked ? [...selectedExpansions, id] : selectedExpansions.filter((selectedId) => selectedId !== id)
  }

  function updateFacet(key: string, value: string) {
    facetSelections = { ...facetSelections, [key]: value }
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
    if (factionId.trim()) params.set('factionId', factionId.trim())
    for (const [key, value] of Object.entries(facetSelections)) {
      if (value) params.set(key, value)
    }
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
    const cards = filteredCards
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
  <title>{data.componentType.label} · TI4 Lookup</title>
  <meta name="description" content={data.componentType.description} />
</svelte:head>

<section class="category-head">
  <div>
    <p class="eyebrow">Component route</p>
    <h1 class="page-title">{data.componentType.label}</h1>
    <p class="muted">{data.componentType.description}</p>
  </div>
  <div class="category-head__stats panel">
    <strong>{visibleCount}</strong>
    <span>matched records</span>
    <small>{data.baseCount} loaded records</small>
  </div>
</section>

<form class="filters panel" method="get" onsubmit={(event) => event.preventDefault()}>
  <label class="field field--wide">
    <span>Search</span>
    <input bind:value={query} name="q" type="search" placeholder={`Search ${data.componentType.shortLabel.toLowerCase()}...`} />
  </label>

  <label class="field">
    <span>Faction ID</span>
    <input bind:value={factionId} name="factionId" placeholder="hacan, sol, nekro..." />
  </label>

  {#each data.facets as facet (facet.key)}
    <label class="field">
      <span>{facet.label}</span>
      <select name={facet.key} value={facetSelections[facet.key] ?? ''} onchange={(event) => updateFacet(facet.key, event.currentTarget.value)}>
        <option value="">All</option>
        {#each facet.options as option (option)}
          <option value={option}>{option}</option>
        {/each}
      </select>
    </label>
  {/each}

  <fieldset class="expansions">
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
    <a class="button button--secondary" href={`/components/${data.componentType.slug}`}>Reset</a>
  </div>
</form>

<FocusPanel card={focusedCard} allCards={allVisibleCards} technologyCards={technologyCards} showTechnologyBoard={!isTechnologyRoute} onDismiss={dismissFocus} onSelect={selectCard} />

{#if visibleCount === 0 && !fuzzyPending}
  <p class="empty panel">No records match this filter set.</p>
{:else if isTechnologyRoute}
  {#if hasQuery}
    <section class="match-section" aria-label="Exact substring matches">
      <header class="match-section__head">
        <h2>Exact matches</h2>
        <span>{exactCards.length}</span>
      </header>
      <TechnologyBoard cards={exactCards} selectedId={focusedCardId} onSelect={selectCard} />
    </section>

    <section class="match-section" aria-label="Fuzzy search matches">
      <header class="match-section__head">
        <h2>Fuzzy matches</h2>
        <span>{fuzzyPending ? 'searching' : fuzzyCards.length}</span>
      </header>
      {#if fuzzyPending}
        <p class="empty panel">Scanning fuzzy index...</p>
      {:else}
        <TechnologyBoard cards={fuzzyCards} selectedId={focusedCardId} onSelect={selectCard} />
      {/if}
    </section>
  {:else}
    <TechnologyBoard cards={exactCards} selectedId={focusedCardId} onSelect={selectCard} />
  {/if}
{:else if hasQuery}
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
  <section class="results" aria-label={`${data.componentType.label} results`}>
    {#each exactCards as card (card.id)}
      <RecordCard {card} selected={card.id === focusedCardId} onSelect={selectCard} />
    {/each}
  </section>
{/if}

<style>
  .category-head {
    align-items: end;
    display: grid;
    gap: var(--space-4);
    grid-template-columns: minmax(0, 1fr) minmax(var(--card-min), var(--detail-width));
    margin-bottom: var(--space-5);
  }

  .category-head__stats {
    display: grid;
    gap: var(--space-1);
    padding: var(--space-4);
  }

  .category-head__stats strong {
    color: var(--color-primary);
    font-family: var(--font-mono);
    font-size: var(--text-2xl);
    line-height: var(--line-tight);
  }

  .category-head__stats span,
  .category-head__stats small {
    color: var(--color-text-muted);
  }

  .filters {
    display: grid;
    gap: var(--space-3);
    grid-template-columns: repeat(auto-fit, minmax(var(--card-min), 1fr));
    margin-bottom: var(--space-5);
    padding: var(--space-4);
  }

  .field {
    display: grid;
    gap: var(--space-2);
  }

  .field--wide {
    grid-column: span 2;
  }

  .field span,
  .expansions legend {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    text-transform: uppercase;
  }

  .expansions {
    border: var(--border-thin);
    border-radius: var(--radius-md);
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    grid-column: 1 / -1;
    margin: 0;
    padding: var(--space-3);
  }

  .expansions label,
  .retired {
    align-items: center;
    color: var(--color-text-muted);
    display: inline-flex;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }

  .expansions input,
  .retired input {
    height: var(--control-height-sm);
  }

  .retired,
  .actions {
    grid-column: 1 / -1;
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
    grid-auto-rows: auto;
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
    padding: var(--space-6);
  }

  @media (max-width: 860px) {
    .category-head {
      grid-template-columns: 1fr;
    }

    .field--wide {
      grid-column: auto;
    }
  }
</style>
