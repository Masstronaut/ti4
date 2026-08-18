<script lang="ts">
  import { onMount } from 'svelte'
  import { goto } from '$app/navigation'
  import RecordCard from '../../../../lib/RecordCard.svelte'
  import { buildFactionSessionView } from '../../../../lib/game/factionSetup'
  import { sessionStore } from '../../../../lib/session/store.svelte'
  import type { PageData } from './$types'

  let { data }: { data: PageData } = $props()

  onMount(() => sessionStore.init())

  const reference = $derived(data.reference)
  const player = $derived(
    sessionStore.session?.players.find((candidate) => candidate.factionId === reference.setup.factionId),
  )
  const view = $derived(
    buildFactionSessionView(reference, player?.technologyIds ?? [], player?.technologyKnowledge ?? 'partial'),
  )
  const recorded = $derived(new Set(view.recordedTechnologyIds))

  function lookup(card: { name: string }): void {
    void goto(`/search?q=${encodeURIComponent(card.name)}`)
  }

  function stat(value: string | undefined): string {
    return value?.trim() ? value : '—'
  }
</script>

<svelte:head><title>{reference.setup.factionName} · TI4 Lookup</title></svelte:head>

<header class="head">
  <img src={`/images/${reference.setup.factionId}.png`} alt="" width="40" height="40" />
  <div>
    <h1 class="page-title">{reference.setup.factionName}</h1>
    <p class="muted">{reference.setup.version}{player ? (player.isLocal ? ' · You' : ' · In this game') : ''}</p>
  </div>
</header>

<section class="panel block" aria-label="Setup">
  <h2 class="section-title">Setup</h2>
  <dl class="facts">
    <div><dt>Commodities</dt><dd>{reference.setup.commodities ?? '—'}</dd></div>
    <div>
      <dt>Home system</dt>
      <dd>
        {#each reference.setup.homePlanets as planet, index (planet.name)}
          {index > 0 ? ', ' : ''}{planet.name}
          {#if planet.resources !== undefined}<span class="muted">{planet.resources}/{planet.influence}</span>{/if}
        {:else}
          —
        {/each}
      </dd>
    </div>
    <div>
      <dt>Starting fleet</dt>
      <dd>
        {#each reference.setup.startingFleet as entry, index (entry.unit)}
          {index > 0 ? ', ' : ''}{entry.count} × {entry.unit}
        {:else}
          —
        {/each}
      </dd>
    </div>
  </dl>

  <h3 class="sub-title">Starting technologies</h3>
  {#if reference.setup.startingTechnologyRule.kind === 'none'}
    <p class="muted">None.</p>
  {:else if reference.setup.startingTechnologyRule.kind === 'special'}
    <p class="muted">{reference.setup.startingTechnologyRule.description}</p>
  {:else if reference.setup.startingTechnologyRule.kind === 'unspecified'}
    <p class="muted">Not defined for this ruleset.</p>
  {:else if reference.setup.startingTechnologyRule.kind === 'choose'}
    <p class="muted">Choose {reference.setup.startingTechnologyRule.count}:</p>
    <div class="cards">
      {#each reference.setup.startingTechnologyOptions as card (card.id)}
        <RecordCard {card} onSelect={lookup} />
      {/each}
    </div>
  {:else}
    <div class="cards">
      {#each reference.setup.startingTechnologies as card (card.id)}
        <div class="tagged" data-owned={recorded.has(card.id)}>
          <RecordCard {card} onSelect={lookup} />
          {#if player}
            <span class="tag">{recorded.has(card.id) ? 'Recorded' : 'Starting — not recorded'}</span>
          {/if}
        </div>
      {/each}
    </div>
  {/if}

  {#if player && view.acquiredTechnologyIds.length > 0}
    <p class="muted">{view.acquiredTechnologyIds.length} further technologies recorded this game.</p>
  {/if}
  {#if player && view.technologyKnowledge === 'partial'}
    <p class="muted">Technology list is partial — anything not listed is unknown, not absent.</p>
  {/if}
</section>

{#if reference.abilities.length > 0}
  <section class="panel block" aria-label="Faction abilities">
    <h2 class="section-title">Abilities</h2>
    <div class="cards">
      {#each reference.abilities as card (card.id)}<RecordCard {card} onSelect={lookup} />{/each}
    </div>
  </section>
{/if}

<section class="panel block" aria-label="Units">
  <h2 class="section-title">Units</h2>
  <ul class="units">
    {#each reference.units as profile (profile.unit)}
      <li>
        <div class="units__head">
          <strong>{profile.base.name}</strong>
          <span class="muted">{profile.unit}</span>
          {#if profile.mobileStructure}
            <span class="tag tag--note">Space area · moves like a ship</span>
          {:else if profile.placement === 'planet'}
            <span class="tag tag--note">On a planet</span>
          {/if}
        </div>
        {#if profile.base.type === 'unit'}
          <dl class="stats">
            <div><dt>Cost</dt><dd>{stat(profile.base.cost)}</dd></div>
            <div><dt>Combat</dt><dd>{stat(profile.base.combat)}</dd></div>
            <div><dt>Move</dt><dd>{stat(profile.base.move)}</dd></div>
            <div><dt>Capacity</dt><dd>{stat(profile.base.capacity)}</dd></div>
          </dl>
          {#if profile.base.unitAbilities || profile.base.textAbilities}
            <p class="muted">{[profile.base.unitAbilities, profile.base.textAbilities].filter(Boolean).join(' ')}</p>
          {/if}
        {/if}
        {#if profile.upgrade}
          <details>
            <summary>Upgrade: {profile.upgrade.name}</summary>
            <RecordCard card={profile.upgrade} onSelect={lookup} />
          </details>
        {/if}
      </li>
    {/each}
  </ul>
</section>

{#each [{ title: 'Leaders', cards: [reference.agent, reference.commander, reference.hero, ...reference.otherLeaders].filter(Boolean) }, { title: 'Faction technologies', cards: reference.factionTechnologies }, { title: 'Unit upgrades', cards: reference.unitUpgrades }, { title: 'Breakthrough', cards: reference.breakthroughs }, { title: 'Promissory notes', cards: reference.promissoryNotes }, { title: 'Legendary planets', cards: reference.legendaryPlanets }, { title: 'Plots', cards: reference.plots }] as group (group.title)}
  {#if group.cards.length > 0}
    <section class="panel block" aria-label={group.title}>
      <h2 class="section-title">{group.title}</h2>
      <div class="cards">
        {#each group.cards as card (card?.id)}
          {#if card}<RecordCard {card} onSelect={lookup} />{/if}
        {/each}
      </div>
    </section>
  {/if}
{/each}

<style>
  .head {
    align-items: center;
    display: flex;
    gap: var(--space-3);
    margin-bottom: var(--space-4);
  }

  .head h1,
  .head p {
    margin: 0;
  }

  .block {
    display: grid;
    gap: var(--space-3);
    margin-bottom: var(--space-4);
    padding: var(--space-4);
  }

  .section-title {
    font-size: var(--text-lg);
    margin: 0;
  }

  .sub-title {
    font-size: var(--text-md);
    margin: 0;
  }

  .block p {
    margin: 0;
  }

  .facts,
  .stats {
    display: grid;
    gap: var(--space-2);
    grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
    margin: 0;
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-transform: uppercase;
  }

  dd {
    margin: 0;
  }

  .cards {
    display: grid;
    gap: var(--space-3);
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
  }

  .tagged {
    display: grid;
    gap: var(--space-1);
  }

  .tag {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .tagged[data-owned='true'] .tag {
    color: var(--color-success);
  }

  .tag--note {
    border: var(--border-thin);
    border-radius: var(--radius-pill);
    color: var(--color-secondary);
    padding: 0 var(--space-2);
  }

  .units {
    display: grid;
    gap: var(--space-3);
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .units li {
    border-top: var(--border-thin);
    display: grid;
    gap: var(--space-2);
    padding-top: var(--space-3);
  }

  .units__head {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  summary {
    cursor: pointer;
    min-height: var(--tap-target);
    padding: var(--space-2) 0;
  }
</style>
