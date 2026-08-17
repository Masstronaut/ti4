<script lang="ts">
  import { COMPONENT_TYPES, cardSummary, type ComponentTypeView } from '../lib/lookup'
  import type { SearchableCard } from '../server/categories'

  let { data } = $props<{
    data: {
      spotlight: Array<{ type: ComponentTypeView; cards: SearchableCard[]; count: number }>
    }
  }>()
</script>

<section class="hero">
  <div>
    <p class="eyebrow">Galactic archive online</p>
    <h1 class="page-title">Twilight Imperium component lookup</h1>
    <p class="hero__copy">
      Search cards, factions, technologies, objectives, planets, and expansion-specific modules without leaving the command deck.
    </p>
  </div>
  <form class="hero__search panel" action="/search" method="get">
    <label for="home-q">Archive search</label>
    <div class="hero__search-row">
      <input id="home-q" name="q" type="search" placeholder="lightwave, warfare, hacan, relic..." />
      <button type="submit">Scan</button>
    </div>
  </form>
</section>

<section class="type-grid" aria-label="Component types">
  {#each COMPONENT_TYPES as type (type.slug)}
    <a class="type-card panel" href={`/components/${type.slug}`}>
      <span class="eyebrow">{type.shortLabel}</span>
      <strong>{type.label}</strong>
      <span>{type.description}</span>
    </a>
  {/each}
</section>

<section class="spotlight" aria-label="Current archive samples">
  <div class="section-heading">
    <p class="eyebrow">Visible records</p>
    <h2>Fast lanes</h2>
  </div>
  <div class="spotlight__grid">
    {#each data.spotlight as group (group.type.slug)}
      <article class="panel sample">
        <header>
          <h3>{group.type.label}</h3>
          <a href={`/components/${group.type.slug}`}>{group.count} records</a>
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
  .hero {
    align-items: end;
    display: grid;
    gap: var(--space-6);
    grid-template-columns: minmax(0, 1fr) minmax(var(--card-min), var(--detail-width));
    margin-bottom: var(--space-8);
  }

  .hero__copy {
    color: var(--color-text-muted);
    font-size: var(--text-lg);
    line-height: var(--line-loose);
    margin: 0;
    max-width: var(--detail-width);
  }

  .hero__search {
    display: grid;
    gap: var(--space-3);
    padding: var(--space-4);
  }

  .hero__search label {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
  }

  .hero__search-row {
    display: flex;
    gap: var(--space-2);
  }

  .hero__search-row input {
    min-width: 0;
    width: 100%;
  }

  .type-grid,
  .spotlight__grid {
    display: grid;
    gap: var(--space-3);
    grid-template-columns: repeat(auto-fit, minmax(var(--card-min), 1fr));
  }

  .type-card {
    display: grid;
    gap: var(--space-2);
    min-height: var(--card-min);
    padding: var(--space-4);
  }

  .type-card strong {
    font-size: var(--text-lg);
  }

  .type-card span:last-child,
  .sample li span {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .type-card:hover {
    border-color: var(--color-primary);
    box-shadow: var(--shadow-glow-primary);
  }

  .spotlight {
    margin-top: var(--space-8);
  }

  .section-heading {
    margin-bottom: var(--space-4);
  }

  .section-heading h2 {
    font-size: var(--text-xl);
    margin: 0;
  }

  .sample {
    padding: var(--space-4);
  }

  .sample header {
    align-items: center;
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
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

  @media (max-width: 860px) {
    .hero {
      grid-template-columns: 1fr;
    }
  }
</style>
