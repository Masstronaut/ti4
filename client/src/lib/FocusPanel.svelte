<script lang="ts">
  import { cardBody, cardSummary } from './lookup'
  import FactionOverview from './FactionOverview.svelte'
  import TechnologyBoard from './TechnologyBoard.svelte'
  import { factionOverview } from './factions'
  import type { SearchableCard } from '../server/categories'

  let {
    card,
    allCards = [],
    technologyCards = [],
    showTechnologyBoard = true,
    onDismiss,
    onSelect,
  } = $props<{
    card: SearchableCard | undefined
    allCards?: SearchableCard[]
    technologyCards?: SearchableCard[]
    showTechnologyBoard?: boolean
    onDismiss: () => void
    onSelect: (card: SearchableCard) => void
  }>()

  const overview = $derived(factionOverview(allCards, card))
</script>

{#if card}
  <aside id="focused-component" class="focus-panel panel" tabindex="-1" aria-label={`Focused ${card.name}`}>
    <button type="button" class="focus-panel__close" aria-label="Dismiss focused card" onclick={onDismiss}>x</button>
    <div class="focus-panel__details">
      <p class="eyebrow">{card.type.replaceAll('_', ' ')}</p>
      <h2>{card.name}</h2>
      <p class="focus-panel__summary">{cardSummary(card)}</p>
      <p class="focus-panel__body">{cardBody(card)}</p>
      <code>{card.id}</code>
    </div>

    {#if overview}
      <FactionOverview {overview} selectedId={card.id} {onSelect} />
    {/if}

    {#if card.type === 'technology' && showTechnologyBoard}
      <TechnologyBoard cards={technologyCards} selectedId={card.id} {onSelect} />
    {/if}
  </aside>
{/if}

<style>
  .focus-panel {
    display: grid;
    gap: var(--space-5);
    margin-bottom: var(--space-5);
    padding: var(--space-5);
    position: relative;
  }

  .focus-panel__close {
    background: var(--color-bg-muted);
    border: var(--border-thin);
    color: var(--color-text);
    font-family: var(--font-mono);
    height: var(--control-height-sm);
    padding: 0;
    position: absolute;
    right: var(--space-3);
    top: var(--space-3);
    width: var(--control-height-sm);
  }

  .focus-panel__details {
    display: grid;
    gap: var(--space-2);
    max-width: 52rem;
    padding-right: var(--space-8);
  }

  .focus-panel__details h2 {
    font-size: var(--text-2xl);
    line-height: var(--line-tight);
    margin: 0;
  }

  .focus-panel__summary {
    color: var(--color-secondary);
    margin: 0;
  }

  .focus-panel__body {
    color: var(--color-text-muted);
    margin: 0;
    white-space: pre-line;
  }

  .focus-panel code {
    color: var(--color-text-subtle);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    overflow-wrap: anywhere;
  }
</style>
