<script lang="ts">
  import { cardAbilityTokens, cardBody, cardFactionTokens, cardSummary, cardSummaryTokens } from './lookup'
  import { parseTechnologyPrerequisites } from './technology'
  import type { SearchableCard } from '../server/categories'

  let {
    card,
    selected = false,
    muted = false,
    relation = '',
    onSelect,
  } = $props<{
    card: SearchableCard
    selected?: boolean
    muted?: boolean
    relation?: string
    onSelect: (card: SearchableCard) => void
  }>()

  const summaryText = $derived(cardSummary(card))
  const summaryTokens = $derived(cardSummaryTokens(card))
  const factionTokens = $derived(cardFactionTokens(card))
  const abilityTokens = $derived(cardAbilityTokens(card))
  const technologyPrerequisites = $derived(card.type === 'technology' ? parseTechnologyPrerequisites(card.prerequisites) : [])
</script>

<article class={['record-card', 'panel', selected && 'record-card--selected', muted && 'record-card--muted']}>
  <button
    type="button"
    class={[
      'record-card__button',
      technologyPrerequisites.length > 0 && 'record-card__button--with-prereqs',
      abilityTokens.length > 0 && 'record-card__button--with-synergy',
    ]}
    aria-pressed={selected}
    onclick={() => onSelect(card)}
  >
    <span class="record-card__head">
      <span>
        <span class="eyebrow">{card.type.replaceAll('_', ' ')}</span>
        <span class="record-card__title">{card.name}</span>
        {#if factionTokens.length}
          <span class="record-card__factions" aria-label="Faction">
            {#each factionTokens as token, index (`${token.label}:${token.iconSrc ?? ''}:${index}`)}
              <span class={['record-card__summary-token', token.iconSrc && 'record-card__summary-token--icon']} title={token.label}>
                {#if token.iconSrc}
                  <img src={token.iconSrc} alt={token.label} loading="lazy" width="20" height="20" />
                {:else}
                  {token.label}
                {/if}
              </span>
            {/each}
          </span>
        {/if}
      </span>
      {#if 'version' in card && card.version}
        <span class="record-card__badge">{card.version}</span>
      {/if}
    </span>
    <span class="record-card__search-text" aria-hidden="true">{summaryText}</span>
    {#if summaryTokens.length}
      <span class="record-card__summary">
        {#each summaryTokens as token, index (`${token.label}:${token.iconSrc ?? ''}:${index}`)}
          <span
            class={[
              'record-card__summary-token',
              token.iconSrc && 'record-card__summary-token--icon',
              token.kind === 'label' && 'record-card__summary-token--label',
              token.kind === 'loop' && 'record-card__summary-token--loop',
            ]}
            title={token.label}
          >
            {#if token.iconSrc}
              <img src={token.iconSrc} alt={token.label} loading="lazy" width="20" height="20" />
            {:else if token.kind === 'loop'}
              <svg viewBox="0 0 24 24" aria-label={token.label} role="img">
                <path d="M17 2l4 4-4 4" />
                <path d="M3 11V9a3 3 0 0 1 3-3h15" />
                <path d="M7 22l-4-4 4-4" />
                <path d="M21 13v2a3 3 0 0 1-3 3H3" />
              </svg>
            {:else}
              {token.label}
            {/if}
          </span>
        {/each}
      </span>
    {/if}
    <span class="record-card__body">{cardBody(card)}</span>
    <span class="record-card__footer" style={technologyPrerequisites.length ? `--prereq-count: ${technologyPrerequisites.length}` : undefined}>
      {#if technologyPrerequisites.length}
        <span class="record-card__prereqs" aria-label="Technology prerequisites">
          {#each technologyPrerequisites as prerequisite, index (`${prerequisite}:${index}`)}
            <img src={`/images/${prerequisite}.png`} alt={prerequisite} loading="lazy" width="20" height="20" />
          {/each}
        </span>
      {/if}
      {#if abilityTokens.length}
        <span class="record-card__synergy" aria-label="Breakthrough synergy">
          <svg class="record-card__synergy-shape" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polygon class="record-card__synergy-fill" points="0,100 18,1 82,1 100,100" />
            <polyline class="record-card__synergy-frame" points="1,99 18,1 82,1 99,99" />
          </svg>
          <span class="record-card__synergy-inner">
            {#each abilityTokens as token, index (`${token.label}:${token.iconSrc ?? ''}:${index}`)}
              <span
                class={[
                  'record-card__summary-token',
                  token.iconSrc && 'record-card__summary-token--icon',
                  token.kind === 'label' && 'record-card__summary-token--label',
                  token.kind === 'loop' && 'record-card__summary-token--loop',
                ]}
                title={token.label}
              >
                {#if token.iconSrc}
                  <img src={token.iconSrc} alt={token.label} loading="lazy" width="20" height="20" />
                {:else if token.kind === 'loop'}
                  <svg viewBox="0 0 24 24" aria-label={token.label} role="img">
                    <path d="M17 2l4 4-4 4" />
                    <path d="M3 11V9a3 3 0 0 1 3-3h15" />
                    <path d="M7 22l-4-4 4-4" />
                    <path d="M21 13v2a3 3 0 0 1-3 3H3" />
                  </svg>
                {:else}
                  {token.label}
                {/if}
              </span>
            {/each}
          </span>
        </span>
      {/if}
      <code>{card.id}</code>
      {#if relation}
        <span>{relation}</span>
      {/if}
    </span>
  </button>
</article>

<style>
  .record-card {
    display: grid;
    min-width: 0;
    transition:
      border-color 120ms ease,
      opacity 120ms ease,
      transform 120ms ease;
  }

  .record-card--selected {
    border-color: var(--color-primary);
    box-shadow: var(--shadow-glow-primary);
  }

  .record-card--muted {
    opacity: 0.42;
  }

  .record-card__button {
    background: transparent;
    border: 0;
    border-radius: var(--radius-lg);
    color: inherit;
    cursor: pointer;
    display: grid;
    gap: var(--space-3);
    height: auto;
    justify-content: stretch;
    min-height: 100%;
    padding: var(--space-4);
    text-align: left;
    width: 100%;
  }

  .record-card__button--with-prereqs .record-card__footer {
    min-height: calc((1.5rem * var(--prereq-count)) + (0.1875rem * (var(--prereq-count) - 1)));
  }

  .record-card__button--with-prereqs .record-card__footer code {
    padding-left: 2.25rem;
  }

  .record-card__button--with-synergy {
    padding-bottom: 0;
  }

  .record-card__button--with-synergy .record-card__footer {
    min-height: 3rem;
    padding-bottom: var(--space-1);
  }

  .record-card__button--with-synergy .record-card__footer code {
    max-width: calc(50% - 5.75rem);
  }

  .record-card__button:hover {
    background: color-mix(in srgb, var(--color-bg-muted) 62%, transparent);
  }

  .record-card__button:focus-visible {
    box-shadow: var(--focus-ring);
    outline: none;
  }

  .record-card__head {
    align-items: start;
    display: flex;
    gap: var(--space-3);
    justify-content: space-between;
    min-width: 0;
  }

  .record-card__title {
    display: block;
    font-size: var(--text-lg);
    font-weight: var(--weight-semibold);
    line-height: var(--line-tight);
    margin-top: var(--space-1);
    overflow-wrap: anywhere;
  }

  .record-card__badge {
    border: var(--border-primary);
    border-radius: var(--radius-pill);
    color: var(--color-primary);
    flex: 0 0 auto;
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    padding: var(--space-1) var(--space-2);
    white-space: nowrap;
  }

  .record-card__factions,
  .record-card__summary {
    align-items: center;
    color: var(--color-secondary);
    display: flex;
    flex-wrap: wrap;
    font-size: var(--text-sm);
    gap: var(--space-2);
    min-height: 1.5rem;
  }

  .record-card__factions {
    margin-top: var(--space-2);
  }


  .record-card__search-text {
    border: 0;
    clip: rect(0 0 0 0);
    clip-path: inset(50%);
    height: 1px;
    margin: -1px;
    overflow: hidden;
    padding: 0;
    position: absolute;
    white-space: nowrap;
    width: 1px;
  }

  .record-card__summary-token {
    align-items: center;
    display: inline-flex;
    min-width: 0;
  }

  .record-card__summary-token--label {
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
  }

  .record-card__summary-token--loop {
    color: var(--color-primary);
    height: 1.75rem;
    justify-content: center;
    width: 1.25rem;
  }

  .record-card__summary-token--loop svg {
    display: block;
    fill: none;
    height: 1rem;
    stroke: currentcolor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 2;
    width: 1rem;
  }

  .record-card__summary-token--icon {
    background: color-mix(in srgb, var(--color-bg-elevated) 78%, transparent);
    border: var(--border-thin);
    border-radius: var(--radius-sm);
    height: 1.75rem;
    justify-content: center;
    width: 1.75rem;
  }

  .record-card__summary-token img {
    display: block;
    height: 1.25rem;
    object-fit: contain;
    width: 1.25rem;
  }

  .record-card__body {
    color: var(--color-text-muted);
  }

  .record-card__footer {
    align-items: end;
    border-top: var(--border-thin);
    color: var(--color-text-subtle);
    display: flex;
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    gap: var(--space-2);
    justify-content: space-between;
    min-width: 0;
    padding-top: var(--space-3);
    position: relative;
  }

  .record-card__prereqs {
    bottom: 0;
    display: grid;
    gap: 0.1875rem;
    left: 0;
    position: absolute;
  }

  .record-card__prereqs img {
    background: color-mix(in srgb, var(--color-bg-elevated) 78%, transparent);
    border: var(--border-thin);
    border-radius: var(--radius-sm);
    display: block;
    height: 1.5rem;
    object-fit: contain;
    padding: 0.125rem;
    width: 1.5rem;
  }

  .record-card__synergy {
    bottom: 0;
    display: flex;
    justify-content: center;
    left: 50%;
    min-height: 2.25rem;
    min-width: 11rem;
    position: absolute;
    transform: translateX(-50%);
  }

  .record-card__synergy-shape {
    display: block;
    height: 100%;
    inset: 0;
    pointer-events: none;
    position: absolute;
    width: 100%;
  }

  .record-card__synergy-fill {
    fill: color-mix(in srgb, var(--color-bg-elevated) 86%, black);
  }

  .record-card__synergy-frame {
    fill: none;
    stroke: var(--color-border-strong);
    stroke-linejoin: round;
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }

  .record-card__synergy-inner {
    align-items: center;
    display: flex;
    gap: var(--space-2);
    justify-content: center;
    min-height: 2.25rem;
    padding: var(--space-1) var(--space-6);
    position: relative;
    width: 100%;
  }

  .record-card__synergy .record-card__summary-token--icon {
    background: transparent;
    border: 0;
  }

  .record-card__footer code {
    color: inherit;
    font-family: inherit;
    overflow-wrap: anywhere;
  }
</style>
