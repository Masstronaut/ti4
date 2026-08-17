<script lang="ts">
  import { cardBody, cardSummary } from './lookup'
  import type { FactionOverview, FactionUnitStack } from './factions'
  import type { SearchableCard } from '../server/categories'

  let {
    overview,
    selectedId = '',
    onSelect,
  } = $props<{
    overview: FactionOverview
    selectedId?: string
    onSelect: (card: SearchableCard) => void
  }>()

  type UnitTier = 'base' | 'upgrade'
  type StatToken = { label: string; value: string }

  let unitTiers = $state<Record<string, UnitTier>>({})

  const leftCards = $derived([...overview.leaders, ...(overview.mech ? [overview.mech] : [])])
  const rightGroups = $derived([
    { label: 'Abilities', cards: overview.abilities },
    { label: 'Technologies', cards: overview.technologies },
    { label: 'Breakthrough', cards: overview.breakthroughs },
  ])

  function cardKind(card: SearchableCard): string {
    if (card.type === 'faction_leader') return card.leaderType
    if (card.type === 'unit') return card.unit
    return card.type.replaceAll('_', ' ')
  }

  function stackKey(stack: FactionUnitStack): string {
    return overview.factionId + ':' + stack.unit + ':' + stack.base.id
  }

  function shownTier(stack: FactionUnitStack): UnitTier {
    return stack.upgrade && unitTiers[stackKey(stack)] === 'upgrade' ? 'upgrade' : 'base'
  }

  function shownUnit(stack: FactionUnitStack): SearchableCard {
    return shownTier(stack) === 'upgrade' && stack.upgrade ? stack.upgrade : stack.base
  }

  function hiddenUnit(stack: FactionUnitStack): SearchableCard | undefined {
    if (!stack.upgrade) return undefined
    return shownTier(stack) === 'upgrade' ? stack.base : stack.upgrade
  }

  function toggleUnitTier(stack: FactionUnitStack) {
    if (!stack.upgrade) {
      onSelect(stack.base)
      return
    }
    const key = stackKey(stack)
    const nextTier = shownTier(stack) === 'upgrade' ? 'base' : 'upgrade'
    const nextCard = nextTier === 'upgrade' ? stack.upgrade : stack.base
    unitTiers = { ...unitTiers, [key]: nextTier }
    onSelect(nextCard)
  }

  function parsedUpgradeStat(effect: string, label: string): string {
    const match = effect.match(new RegExp('\\b' + label + '\\s+([0-9]+(?:\\([^)]+\\))?)', 'i'))
    return match?.[1] ?? ''
  }

  function unitStats(card: SearchableCard): StatToken[] {
    if (card.type === 'unit') {
      return [
        { label: 'Cost', value: card.cost },
        { label: 'Combat', value: card.combat },
        { label: 'Move', value: card.move },
        { label: 'Capacity', value: card.capacity },
      ].filter((stat) => stat.value)
    }
    if (card.type === 'technology' && card.techType.toLowerCase() === 'unit upgrade') {
      return ['Cost', 'Combat', 'Move', 'Capacity']
        .map((label) => ({ label, value: parsedUpgradeStat(card.effect, label) }))
        .filter((stat) => stat.value)
    }
    return []
  }
</script>

<section class="faction-overview" aria-label={overview.factionName + ' faction overview'}>
  <header class="faction-overview__head">
    <span class="eyebrow">Faction board</span>
    <strong>{overview.factionName}</strong>
  </header>

  <div class="faction-overview__board">
    <section class="faction-overview__rail" aria-label="Leaders and mech">
      <h3>Leaders and mech</h3>
      <div class="faction-overview__stack">
        {#each leftCards as card (card.id)}
          <button
            type="button"
            class={['faction-tile', card.id === selectedId && 'faction-tile--selected']}
            aria-pressed={card.id === selectedId}
            onclick={() => onSelect(card)}
          >
            <span class="faction-tile__kind">{cardKind(card)}</span>
            <span class="faction-tile__name">{card.name}</span>
            <span class="faction-tile__body">{cardBody(card)}</span>
          </button>
        {/each}
      </div>
    </section>

    <section class="faction-overview__units" aria-label="Faction units">
      <h3>Units</h3>
      <div class="faction-overview__unit-grid">
        {#each overview.unitStacks as stack (stackKey(stack))}
          {@const current = shownUnit(stack)}
          {@const alternate = hiddenUnit(stack)}
          <article class={['unit-stack', current.id === selectedId && 'unit-stack--selected']}>
            <button
              type="button"
              class="unit-stack__top"
              aria-label={alternate ? 'Show ' + alternate.name : 'Focus ' + current.name}
              aria-pressed={current.id === selectedId}
              onclick={() => toggleUnitTier(stack)}
            >
              <span class="faction-tile__kind">{stack.unit}</span>
              <span class="faction-tile__name">{current.name}</span>
              <span class="unit-stack__stats" aria-label={current.name + ' stats'}>
                {#each unitStats(current) as stat (stat.label)}
                  <span><strong>{stat.label}</strong>{stat.value}</span>
                {/each}
              </span>
              <span class="faction-tile__body">{cardBody(current)}</span>
            </button>
            {#if alternate}
              <div class="unit-stack__under" aria-hidden="true">
                <span>{alternate.name}</span>
              </div>
            {/if}
          </article>
        {/each}
      </div>
    </section>

    <aside class="faction-overview__rail" aria-label="Faction abilities, technologies, and breakthrough">
      {#each rightGroups as group (group.label)}
        {#if group.cards.length > 0}
          <section class="faction-overview__group">
            <h3>{group.label}</h3>
            <div class="faction-overview__stack">
              {#each group.cards as card (card.id)}
                <button
                  type="button"
                  class={['faction-tile', card.id === selectedId && 'faction-tile--selected']}
                  aria-pressed={card.id === selectedId}
                  onclick={() => onSelect(card)}
                >
                  <span class="faction-tile__kind">{cardSummary(card)}</span>
                  <span class="faction-tile__name">{card.name}</span>
                  <span class="faction-tile__body">{cardBody(card)}</span>
                </button>
              {/each}
            </div>
          </section>
        {/if}
      {/each}
    </aside>
  </div>
</section>

<style>
  .faction-overview {
    display: grid;
    gap: var(--space-3);
  }

  .faction-overview__head {
    align-items: baseline;
    display: flex;
    gap: var(--space-3);
  }

  .faction-overview__head strong {
    font-size: var(--text-xl);
    line-height: var(--line-tight);
  }

  .faction-overview__board {
    align-items: start;
    display: grid;
    gap: var(--space-3);
    grid-template-columns: minmax(12rem, 0.85fr) minmax(20rem, 1.55fr) minmax(14rem, 1fr);
  }

  .faction-overview__rail,
  .faction-overview__units,
  .faction-overview__group {
    display: grid;
    gap: var(--space-3);
    min-width: 0;
  }

  .faction-overview h3 {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    margin: 0;
    text-transform: uppercase;
  }

  .faction-overview__stack,
  .faction-overview__unit-grid {
    display: grid;
    gap: var(--space-2);
  }

  .faction-overview__unit-grid {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
  }

  .faction-tile,
  .unit-stack__top {
    align-items: stretch;
    background: color-mix(in srgb, var(--color-bg-elevated) 78%, transparent);
    border: var(--border-thin);
    color: var(--color-text);
    display: grid;
    gap: var(--space-1);
    height: auto;
    justify-content: stretch;
    min-height: 6.5rem;
    padding: var(--space-3);
    text-align: left;
  }

  .faction-tile:hover,
  .unit-stack__top:hover {
    background: var(--color-bg-muted);
  }

  .faction-tile--selected,
  .unit-stack--selected .unit-stack__top {
    border-color: var(--color-primary);
    box-shadow: var(--shadow-glow-primary);
  }

  .faction-tile__kind {
    color: var(--color-primary);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    text-transform: uppercase;
  }

  .faction-tile__name {
    font-weight: var(--weight-semibold);
    line-height: var(--line-tight);
    overflow-wrap: anywhere;
  }

  .faction-tile__body {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .unit-stack {
    display: grid;
    isolation: isolate;
    min-width: 0;
    padding-bottom: var(--space-2);
    position: relative;
  }

  .unit-stack__top {
    border-color: color-mix(in srgb, var(--color-primary) 38%, transparent);
    border-radius: var(--radius-md);
    min-height: 12rem;
    position: relative;
    z-index: 1;
  }

  .unit-stack__under {
    background: var(--color-bg-muted);
    border: var(--border-thin);
    border-radius: var(--radius-md);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    inset: auto var(--space-2) 0 var(--space-2);
    min-height: 2.25rem;
    padding: var(--space-2) var(--space-3);
    position: absolute;
    transform: translateY(var(--space-2));
    z-index: 0;
  }

  .unit-stack__stats {
    display: grid;
    gap: var(--space-1);
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .unit-stack__stats span {
    border: var(--border-thin);
    border-radius: var(--radius-sm);
    color: var(--color-text);
    display: grid;
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    gap: 0.125rem;
    min-width: 0;
    padding: var(--space-1) var(--space-2);
  }

  .unit-stack__stats strong {
    color: var(--color-text-muted);
    font-size: 0.625rem;
    text-transform: uppercase;
  }

  @media (max-width: 980px) {
    .faction-overview__board {
      grid-template-columns: 1fr;
    }
  }
</style>
