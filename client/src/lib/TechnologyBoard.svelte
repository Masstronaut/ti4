<script lang="ts">
  import RecordCard from './RecordCard.svelte'
  import { parseTechnologyPrerequisites, technologyColumns, technologyRelation, technologyColor } from './technology'
  import type { SearchableCard } from '../server/categories'

  let {
    cards,
    selectedId = '',
    onSelect,
  } = $props<{
    cards: SearchableCard[]
    selectedId?: string
    onSelect: (card: SearchableCard) => void
  }>()

  const technologies = $derived(cards.filter((card: SearchableCard) => card.type === 'technology'))
  const selected = $derived(technologies.find((card: SearchableCard) => card.id === selectedId))
  const columns = $derived(technologyColumns(technologies, selectedId))

  function relationLabel(card: SearchableCard): string {
    const relation = technologyRelation(card, selected)
    if (relation === 'candidate') return 'prereq match'
    if (relation === 'dependent') return 'unlocks'
    return ''
  }

  function prereqLabel(card: SearchableCard): string {
    const prereqs = card.type === 'technology' ? parseTechnologyPrerequisites(card.prerequisites) : []
    return prereqs.length > 0 ? prereqs.join(' + ') : 'none'
  }

  function techLabel(card: SearchableCard): string {
    return technologyColor(card) ?? (card.type === 'technology' && card.techType ? card.techType : 'technology')
  }
</script>

<section class="tech-board" aria-label="Technology prerequisite board">
  {#if selected}
    <div class="tech-board__context panel">
      <span class={['tech-chip', technologyColor(selected) && `tech-chip--${technologyColor(selected)}`]}>{techLabel(selected)}</span>
      <strong>{selected.name}</strong>
      <span>{prereqLabel(selected)}</span>
    </div>
  {/if}

  <div class="tech-board__columns">
    {#each columns as column (column.prereqCount)}
      <section class="tech-column" aria-label={`${column.prereqCount} prerequisite technologies`}>
        <header>
          <span>{column.prereqCount}</span>
          <strong>{column.prereqCount === 1 ? 'prerequisite' : 'prerequisites'}</strong>
        </header>
        <div class="tech-column__cards">
          {#each column.technologies as card (card.id)}
            {@const relation = technologyRelation(card, selected)}
            <RecordCard card={card} selected={relation === 'selected'} muted={relation === 'muted'} relation={relationLabel(card)} {onSelect} />
          {/each}
        </div>
      </section>
    {/each}
  </div>
</section>

<style>
  .tech-board {
    display: grid;
    gap: var(--space-4);
  }

  .tech-board__context {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
  }

  .tech-board__context strong {
    color: var(--color-text);
  }

  .tech-board__context span:last-child {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: var(--text-sm);
  }

  .tech-chip {
    border: var(--border-thin);
    border-radius: var(--radius-pill);
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    padding: var(--space-1) var(--space-2);
    text-transform: uppercase;
  }

  .tech-chip--blue {
    border-color: var(--color-info);
    color: var(--color-info);
  }

  .tech-chip--yellow {
    border-color: var(--color-secondary);
    color: var(--color-secondary);
  }

  .tech-chip--green {
    border-color: var(--color-success);
    color: var(--color-success);
  }

  .tech-chip--red {
    border-color: var(--color-danger);
    color: var(--color-danger);
  }

  .tech-board__columns {
    align-items: start;
    display: grid;
    gap: var(--space-3);
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  }

  .tech-column {
    align-content: start;
    align-self: start;
    border-left: var(--border-thin);
    display: grid;
    gap: var(--space-3);
    grid-template-rows: auto auto;
    min-width: 0;
    padding-left: var(--space-3);
  }

  .tech-column header {
    align-items: baseline;
    display: flex;
    gap: var(--space-2);
  }

  .tech-column header span {
    color: var(--color-primary);
    font-family: var(--font-mono);
    font-size: var(--text-xl);
    font-weight: var(--weight-bold);
  }

  .tech-column header strong {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    text-transform: uppercase;
  }

  .tech-column__cards {
    display: grid;
    gap: var(--space-3);
  }
</style>
