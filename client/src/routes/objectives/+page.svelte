<script lang="ts">
  import { onMount } from 'svelte'
  import { publicObjectives } from '../../lib/game/objectiveData'
  import { evaluateAllPublicObjectives, type ObjectiveEvaluation } from '../../lib/game/objectives'
  import FuzzySelect from '../../lib/ui/FuzzySelect.svelte'
  import type { FuzzyEntry } from '../../lib/fuzzy'
  import { sessionStore } from '../../lib/session/store.svelte'

  onMount(() => sessionStore.init())

  let selectedPlayerId = $state<string | undefined>(undefined)

  const session = $derived(sessionStore.session)
  const players = $derived(session?.players ?? [])
  const player = $derived(players.find((entry) => entry.id === selectedPlayerId) ?? players.find((entry) => entry.isLocal))
  const revealedIds = $derived(new Set(session?.revealedObjectives.map((entry) => entry.objectiveId) ?? []))

  const evaluations = $derived<ObjectiveEvaluation[]>(
    session && player ? evaluateAllPublicObjectives(session, player.id).filter((entry) => revealedIds.has(entry.objective.id)) : [],
  )

  const objectiveEntries = $derived<Array<FuzzyEntry<{ id: string; stage: string }>>>(
    publicObjectives
      .filter((objective) => !revealedIds.has(objective.id))
      .map((objective) => ({
        id: objective.id,
        label: objective.name,
        secondary: `${objective.stage} · ${objective.points} VP`,
        keywords: [objective.stage, objective.condition],
        value: { id: objective.id, stage: objective.stage },
      })),
  )

  const STATUS_LABEL = {
    satisfied: 'Satisfied now',
    notSatisfied: 'Not satisfied',
    unknown: 'Not enough recorded',
  } as const
</script>

<svelte:head><title>Objectives · TI4 Lookup</title></svelte:head>

<h1 class="page-title">Objectives</h1>

{#if !session}
  <p class="panel note">Objectives need a game. <a href="/game">Set one up</a>.</p>
{:else}
  <div class="players" role="group" aria-label="Player">
    {#each players as entry (entry.id)}
      <button type="button" class="chip" aria-pressed={player?.id === entry.id} onclick={() => (selectedPlayerId = entry.id)}>
        {entry.name ?? entry.factionId ?? 'Player'}{entry.isLocal ? ' (you)' : ''}
      </button>
    {/each}
  </div>

  <div class="panel block">
    <FuzzySelect
      entries={objectiveEntries}
      label="Reveal a public objective"
      placeholder="corner, weaponry, outposts…"
      multiAdd
      onselect={(objective) =>
        sessionStore.mutate({ kind: 'REVEAL_OBJECTIVE', objectiveId: objective.id, stage: objective.stage })}
    />
  </div>

  {#each evaluations as evaluation (evaluation.objective.id)}
    <article class="panel objective" data-status={evaluation.status}>
      <header>
        <div>
          <p class="eyebrow">{evaluation.objective.stage} · {evaluation.objective.points} VP</p>
          <h2>{evaluation.objective.name}</h2>
        </div>
        <span class="status">{STATUS_LABEL[evaluation.status]}</span>
      </header>

      <p class="condition">{evaluation.objective.condition}</p>

      {#if evaluation.recordedScored}
        <p class="scored">Recorded as scored — historical, independent of current eligibility.</p>
      {/if}

      {#if evaluation.evidence.length > 0}
        <ul class="evidence">
          {#each evaluation.evidence as item (item.kind + item.id)}
            <li><span class="muted">{item.kind}</span> {item.label}{item.value !== undefined ? ` (${item.value})` : ''}</li>
          {/each}
        </ul>
      {/if}

      {#each evaluation.remaining as remaining (remaining)}
        <p class="remaining">Still needs: {remaining}</p>
      {/each}

      {#each evaluation.missingFacts as missing (missing)}
        <p class="missing">Unrecorded: {missing}</p>
      {/each}

      <div class="actions">
        {#if player}
          {#if evaluation.recordedScored}
            <button
              type="button"
              onclick={() =>
                sessionStore.mutate({ kind: 'UNSCORE_OBJECTIVE', playerId: player.id, objectiveId: evaluation.objective.id })}
            >
              Unscore
            </button>
          {:else}
            <button
              type="button"
              onclick={() =>
                sessionStore.mutate({ kind: 'SCORE_OBJECTIVE', playerId: player.id, objectiveId: evaluation.objective.id })}
            >
              Mark scored
            </button>
          {/if}
        {/if}
        <button
          type="button"
          onclick={() => sessionStore.mutate({ kind: 'HIDE_OBJECTIVE', objectiveId: evaluation.objective.id })}
        >
          Remove
        </button>
      </div>
    </article>
  {:else}
    <p class="panel note muted">No public objectives revealed yet.</p>
  {/each}
{/if}

<style>
  .note {
    padding: var(--space-3);
  }

  .note a {
    color: var(--color-primary);
  }

  .players {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-bottom: var(--space-3);
  }

  .block {
    margin-bottom: var(--space-4);
    padding: var(--space-4);
  }

  .objective {
    display: grid;
    gap: var(--space-2);
    margin-bottom: var(--space-3);
    padding: var(--space-4);
  }

  .objective p {
    margin: 0;
  }

  .objective h2 {
    font-size: var(--text-lg);
    margin: 0;
  }

  header {
    align-items: start;
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    justify-content: space-between;
  }

  .status {
    border: var(--border-thin);
    border-radius: var(--radius-pill);
    font-size: var(--text-xs);
    padding: 2px var(--space-3);
  }

  .objective[data-status='satisfied'] .status {
    border-color: var(--color-success);
    color: var(--color-success);
  }

  .objective[data-status='unknown'] .status {
    border-color: var(--color-warning);
    color: var(--color-warning);
  }

  .condition {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .scored {
    color: var(--color-info);
    font-size: var(--text-sm);
  }

  .evidence {
    display: grid;
    gap: 2px;
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .evidence li {
    font-size: var(--text-sm);
  }

  .remaining {
    color: var(--color-secondary);
    font-size: var(--text-sm);
  }

  .missing {
    color: var(--color-warning);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
