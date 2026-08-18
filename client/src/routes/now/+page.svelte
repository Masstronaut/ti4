<script lang="ts">
  import { onMount } from 'svelte'
  import { SCENARIOS, searchScenarios, type ScenarioDefinition } from '../../lib/game/scenarios'
  import { getReminders, type Reminder } from '../../lib/game/reminders'
  import { sessionStore } from '../../lib/session/store.svelte'

  onMount(() => sessionStore.init())

  let scenarioId = $state('take-planet')
  let query = $state('')
  let showUnavailable = $state(false)
  let showAcquirable = $state(false)

  const matches = $derived(query.trim() ? searchScenarios(query) : SCENARIOS)
  const scenario = $derived<ScenarioDefinition | undefined>(
    SCENARIOS.find((entry) => entry.id === scenarioId) ?? matches[0] ?? SCENARIOS[0],
  )
  const session = $derived(sessionStore.session)
  const groups = $derived(session && scenario ? getReminders(session, scenario) : undefined)

  function apply(reminder: Reminder, actionIndex: number): void {
    const action = reminder.actions[actionIndex]
    if (action) sessionStore.mutate(action.mutation)
  }
</script>

<svelte:head><title>What now? · TI4 Lookup</title></svelte:head>

<h1 class="page-title">What's happening?</h1>

{#if !session}
  <p class="panel note">
    Reminders need a game. <a href="/game">Set one up</a> — a faction is enough to start.
  </p>
{:else}
  <label class="search">
    <span class="visually-hidden">Find a scenario</span>
    <input
      type="search"
      bind:value={query}
      placeholder="ground combat, explore, agenda…"
      enterkeyhint="search"
      autocapitalize="none"
    />
  </label>

  <div class="scenarios" role="group" aria-label="Scenarios">
    {#each matches.slice(0, 14) as entry (entry.id)}
      <button
        type="button"
        class="chip"
        aria-pressed={scenario?.id === entry.id}
        onclick={() => (scenarioId = entry.id)}
      >
        {entry.name}
      </button>
    {/each}
  </div>

  {#if groups}
    <section aria-live="polite">
      <h2 class="group-title">Available now</h2>
      {#each groups.availableNow as reminder (reminder.id)}
        <article class="panel reminder">
          <p class="reminder__timing">{reminder.timing}</p>
          <p class="reminder__source">
            {reminder.component.name}
            {#if reminder.pinned}<span class="pin" title="Pinned">★</span>{/if}
          </p>
          <p class="reminder__text">{reminder.displayText}</p>

          {#each reminder.userChecks as check (check)}
            <p class="reminder__check">✓ {check}</p>
          {/each}
          {#each reminder.informational as note (note)}
            <p class="muted small">{note}</p>
          {/each}

          {#if reminder.actions.length > 0}
            <div class="reminder__actions">
              {#each reminder.actions as action, index (action.label)}
                <button type="button" onclick={() => apply(reminder, index)}>{action.label}</button>
              {/each}
            </div>
          {/if}

          <details>
            <summary>Rules text</summary>
            <p class="muted small">{reminder.rulesText}</p>
            <p class="muted small">{reminder.source?.product ?? ''} {reminder.source?.version ?? ''}</p>
          </details>
        </article>
      {:else}
        <p class="panel note muted">Nothing you own triggers here.</p>
      {/each}

      <details class="collapsed panel" bind:open={showUnavailable}>
        <summary>Owned, but unavailable ({groups.ownedUnavailable.length})</summary>
        {#each groups.ownedUnavailable as reminder (reminder.id)}
          <p class="row">
            <strong>{reminder.component.name}</strong>
            <span class="muted small">{reminder.availability}</span>
          </p>
        {/each}
      </details>

      <details class="collapsed panel" bind:open={showAcquirable}>
        <summary>You could acquire ({groups.youCouldAcquire.length})</summary>
        {#each groups.youCouldAcquire as reminder (reminder.id)}
          <p class="row">
            <strong>{reminder.component.name}</strong>
            <span class="muted small">{reminder.acquisition ?? reminder.timing}</span>
          </p>
        {/each}
      </details>
    </section>
  {/if}

  {#if sessionStore.canUndo}
    <button type="button" class="undo" onclick={() => sessionStore.undo()}>Undo last change</button>
  {/if}
{/if}

<style>
  .note {
    padding: var(--space-3);
  }

  .note a {
    color: var(--color-primary);
  }

  .search {
    display: block;
    margin-bottom: var(--space-3);
  }

  .search input {
    width: 100%;
  }

  .scenarios {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-bottom: var(--space-4);
  }

  .group-title {
    font-size: var(--text-md);
    margin: 0 0 var(--space-2);
  }

  .reminder {
    display: grid;
    gap: var(--space-1);
    margin-bottom: var(--space-3);
    padding: var(--space-4);
  }

  .reminder p {
    margin: 0;
  }

  /* Timing leads: remembering *when* is the actual bookkeeping problem. */
  .reminder__timing {
    color: var(--color-primary);
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
    line-height: var(--line-tight);
  }

  .reminder__source {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .reminder__text {
    font-size: var(--text-md);
  }

  .reminder__check {
    color: var(--color-secondary);
    font-size: var(--text-sm);
  }

  .reminder__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }

  .small {
    font-size: var(--text-sm);
  }

  .pin {
    color: var(--color-secondary);
  }

  .collapsed {
    margin-bottom: var(--space-3);
    padding: var(--space-3);
  }

  summary {
    cursor: pointer;
    min-height: var(--tap-target);
    padding: var(--space-2) 0;
  }

  .row {
    border-top: var(--border-thin);
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    justify-content: space-between;
    margin: 0;
    padding: var(--space-2) 0 0;
  }

  .undo {
    margin-top: var(--space-3);
  }
</style>
