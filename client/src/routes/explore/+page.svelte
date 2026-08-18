<script lang="ts">
  import { onMount } from 'svelte'
  import { describeDeck, type ExplorationContext } from '../../lib/game/exploration'
  import type { ExplorationTrait } from '../../lib/session/types'
  import { sessionStore } from '../../lib/session/store.svelte'

  const TRAITS: Array<{ id: ExplorationTrait; label: string; glyph: string }> = [
    { id: 'cultural', label: 'Cultural', glyph: '🔵' },
    { id: 'hazardous', label: 'Hazardous', glyph: '🔴' },
    { id: 'industrial', label: 'Industrial', glyph: '🟢' },
    { id: 'frontier', label: 'Frontier', glyph: '⬦' },
  ]

  onMount(() => sessionStore.init())

  let trait = $state<ExplorationTrait>('hazardous')
  let hasMech = $state(false)
  let justTookPlanet = $state(false)
  let showDetail = $state(false)

  const player = $derived(sessionStore.session?.players.find((entry) => entry.isLocal))
  const deckState = $derived(sessionStore.session?.decks.exploration.find((deck) => deck.trait === trait))

  const context = $derived<ExplorationContext>({
    trait,
    factionId: player?.factionId,
    hasMech,
    gainedPlanetControl: justTookPlanet,
    controlsPlanet: justTookPlanet,
    timing: 'explore-planet',
    components: player?.technologyIds ?? [],
    deckState,
  })

  const description = $derived(describeDeck(trait, context))

  function percent(value: number): string {
    return `${(value * 100).toFixed(1)}%`
  }
</script>

<svelte:head><title>Exploration odds · TI4 Lookup</title></svelte:head>

<h1 class="page-title">Exploration</h1>

<div class="traits" role="tablist" aria-label="Exploration deck">
  {#each TRAITS as option (option.id)}
    <button
      type="button"
      class="chip"
      role="tab"
      aria-selected={trait === option.id}
      onclick={() => (trait = option.id)}
    >
      <span aria-hidden="true">{option.glyph}</span>
      {option.label}
    </button>
  {/each}
</div>

<div class="toggles">
  <label class="chip">
    <input type="checkbox" bind:checked={hasMech} />
    Mech on the planet
  </label>
  <label class="chip">
    <input type="checkbox" bind:checked={justTookPlanet} />
    Just gained control
  </label>
</div>

<!-- Answer first: the recommendation and headline odds lead the view. -->
<section class="answer panel" aria-live="polite">
  <p class="eyebrow">{description.title}</p>
  <p class="answer__recommendation">{description.recommendation}</p>
  <p class="answer__summary">{description.summary}</p>
  {#if description.probabilityMode === 'draw-two-choose-one'}
    <p class="answer__mode">Draw 2 → resolve 1</p>
  {/if}
  {#if description.deck.usedBaselineFallback}
    <p class="answer__note muted">Fresh-deck baseline — no cards recorded as removed yet.</p>
  {/if}
</section>

{#if description.guidance.length > 0}
  <section class="guidance stack" aria-label="Applicable components">
    {#each description.guidance as note (note.title)}
      <article class="panel note" data-priority={note.priority}>
        <strong>{note.title}</strong>
        <span class="muted">{note.message}</span>
      </article>
    {/each}
  </section>
{/if}

<section class="odds panel" aria-label="Outcome probabilities">
  <table>
    <thead>
      <tr>
        <th scope="col">Outcome</th>
        <th scope="col">Cards</th>
        <th scope="col">Odds</th>
      </tr>
    </thead>
    <tbody>
      {#each description.outcomes as row (row.outcome.id)}
        <tr>
          <th scope="row">{row.outcome.label}</th>
          <td>{row.matchingCount}/{row.totalRemaining}</td>
          <td>
            <strong>{percent(row.probability)}</strong>
            {#if row.mode !== 'normal'}
              <span class="odds__base muted">was {percent(row.normalProbability)}</span>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</section>

<details class="details panel" bind:open={showDetail}>
  <summary>Deck details</summary>
  <ul class="composition">
    {#each description.composition as card (card.id)}
      <li>
        <span>{card.name}</span>
        <span class="muted">×{card.quantity} · {card.tags.join(', ')}</span>
      </li>
    {/each}
  </ul>
</details>

<style>
  .traits {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-bottom: var(--space-3);
  }

  .toggles {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-bottom: var(--space-4);
  }

  .toggles label {
    gap: var(--space-2);
  }

  .toggles input {
    height: 1.25rem;
    width: 1.25rem;
  }

  .answer {
    display: grid;
    gap: var(--space-1);
    margin-bottom: var(--space-4);
    padding: var(--space-4);
  }

  .answer p {
    margin: 0;
  }

  .answer__recommendation {
    font-size: var(--text-xl);
    font-weight: var(--weight-bold);
    line-height: var(--line-tight);
  }

  .answer__summary {
    color: var(--color-text);
    font-family: var(--font-mono);
    font-size: var(--text-md);
  }

  .answer__mode,
  .answer__note {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .guidance {
    margin-bottom: var(--space-4);
  }

  .note {
    display: grid;
    gap: 2px;
    padding: var(--space-3);
  }

  .note[data-priority='warning'] {
    border-color: var(--color-warning);
  }

  .note[data-priority='recommendation'] {
    border-color: var(--color-primary);
  }

  .odds {
    margin-bottom: var(--space-4);
    overflow-x: auto;
    padding: var(--space-2);
  }

  table {
    border-collapse: collapse;
    width: 100%;
  }

  th,
  td {
    padding: var(--space-2);
    text-align: left;
  }

  thead th {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-transform: uppercase;
  }

  tbody tr {
    border-top: var(--border-thin);
  }

  tbody th {
    font-weight: var(--weight-medium);
  }

  .odds__base {
    display: block;
    font-size: var(--text-xs);
  }

  .details {
    padding: var(--space-3);
  }

  summary {
    cursor: pointer;
    min-height: var(--tap-target);
    padding: var(--space-2) 0;
  }

  .composition {
    display: grid;
    gap: var(--space-2);
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .composition li {
    border-top: var(--border-thin);
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    justify-content: space-between;
    padding-top: var(--space-2);
  }
</style>
