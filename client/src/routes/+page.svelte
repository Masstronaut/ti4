<script lang="ts">
  import { COMPONENT_TYPES, cardSummary } from '../lib/lookup'
  import { sessionStore } from '../lib/session/store.svelte'
  import type { PageData } from './$types'

  let { data }: { data: PageData } = $props()

  /** High-frequency in-game tasks, each one tap from here. */
  const TASKS = [
    { href: '/now', glyph: '⏱', label: 'What now?', hint: 'Scenario reminders' },
    { href: '/explore', glyph: '🜨', label: 'Explore', hint: 'Deck odds' },
    { href: '/combat', glyph: '⚔', label: 'Combat', hint: 'Win estimate' },
    { href: '/objectives', glyph: '★', label: 'Objectives', hint: 'Who qualifies' },
    { href: '/map', glyph: '⬡', label: 'Map', hint: 'Systems & overlays' },
    { href: '/game', glyph: '◆', label: 'Game', hint: 'Players & factions' },
  ]

  const activeGame = $derived(sessionStore.session)
</script>

<section class="lead">
  <form class="lead__search panel" action="/search" method="get" role="search">
    <label class="visually-hidden" for="home-q">Search all components</label>
    <div class="lead__row">
      <input
        id="home-q"
        name="q"
        type="search"
        placeholder="lightwave, warfare, saar, relic…"
        enterkeyhint="search"
        autocapitalize="none"
        autocorrect="off"
      />
      <button type="submit">Search</button>
    </div>
  </form>
</section>

<section class="tasks" aria-label="During the game">
  {#each TASKS as task (task.href)}
    <a class="task panel" href={task.href}>
      <span class="task__glyph" aria-hidden="true">{task.glyph}</span>
      <strong>{task.label}</strong>
      <span class="task__hint">{task.hint}</span>
    </a>
  {/each}
</section>

{#if !activeGame}
  <section class="setup panel">
    <p class="eyebrow">Optional</p>
    <p class="muted">
      Record a game to unlock faction-aware reminders, objective progress, and combat estimates. Lookup works
      without it.
    </p>
    <a class="button" href="/game">Start a game</a>
  </section>
{/if}

<section aria-label="Component types">
  <h2 class="section-title">Browse components</h2>
  <div class="type-grid">
    {#each COMPONENT_TYPES as type (type.slug)}
      <a class="type-card panel" href={`/components/${type.slug}`}>
        <strong>{type.shortLabel}</strong>
        <span class="type-card__desc">{type.label}</span>
      </a>
    {/each}
  </div>
</section>

<section class="spotlight" aria-label="Current archive samples">
  <h2 class="section-title">Fast lanes</h2>
  <div class="spotlight__grid">
    {#each data.spotlight as group (group.type.slug)}
      <article class="panel sample">
        <header>
          <h3>{group.type.label}</h3>
          <a href={`/components/${group.type.slug}`}>{group.count}</a>
        </header>
        <ul>
          {#each group.cards as card (card.id)}
            <li>
              <strong>{card.name}</strong>
              <span>{cardSummary(card)}</span>
            </li>
          {/each}
        </ul>
      </article>
    {/each}
  </div>
</section>

<style>
  .lead {
    margin-bottom: var(--space-4);
  }

  .lead__search {
    padding: var(--space-3);
  }

  .lead__row {
    display: flex;
    gap: var(--space-2);
  }

  .lead__row input {
    flex: 1;
    min-width: 0;
  }

  .lead__row button {
    flex: 0 0 auto;
  }

  .tasks {
    display: grid;
    gap: var(--space-2);
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-bottom: var(--space-6);
  }

  .task {
    align-content: start;
    display: grid;
    gap: 2px;
    min-height: var(--tap-target);
    padding: var(--space-3);
  }

  .task__glyph {
    font-size: var(--text-xl);
    line-height: 1;
  }

  .task__hint {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .task:hover {
    border-color: var(--color-primary);
  }

  .setup {
    display: grid;
    gap: var(--space-2);
    justify-items: start;
    margin-bottom: var(--space-6);
    padding: var(--space-4);
  }

  .setup p {
    margin: 0;
  }

  .section-title {
    font-size: var(--text-lg);
    margin: 0 0 var(--space-3);
  }

  .type-grid {
    display: grid;
    gap: var(--space-2);
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
  }

  .type-card {
    display: grid;
    gap: 2px;
    min-height: var(--tap-target);
    padding: var(--space-3);
  }

  .type-card__desc,
  .sample li span {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .type-card:hover {
    border-color: var(--color-primary);
    box-shadow: var(--shadow-glow-primary);
  }

  .spotlight {
    margin-top: var(--space-8);
  }

  .spotlight__grid {
    display: grid;
    gap: var(--space-3);
    grid-template-columns: repeat(auto-fit, minmax(var(--card-min), 1fr));
  }

  .sample {
    padding: var(--space-4);
  }

  .sample header {
    align-items: center;
    display: flex;
    gap: var(--space-3);
    justify-content: space-between;
    margin-bottom: var(--space-3);
  }

  .sample h3 {
    font-size: var(--text-md);
    margin: 0;
  }

  .sample header a {
    color: var(--color-primary);
    font-size: var(--text-sm);
  }

  .sample ul {
    display: grid;
    gap: var(--space-3);
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .sample li {
    border-top: var(--border-thin);
    display: grid;
    gap: var(--space-1);
    padding-top: var(--space-3);
  }

  @media (min-width: 45rem) {
    .tasks {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
</style>
