<script lang="ts">
  import { onMount } from 'svelte'
  import FuzzySelect from '../../lib/ui/FuzzySelect.svelte'
  import type { FuzzyEntry } from '../../lib/fuzzy'
  import { sessionStore } from '../../lib/session/store.svelte'
  import type { PhaseId, PlayerState } from '../../lib/session/types'

  interface FactionOption {
    id: string
    name: string
    version: string
  }

  interface TechnologyOption {
    id: string
    name: string
    techType: string
    factionId: string
    factionName: string
  }

  let { data }: { data: { factionOptions: FactionOption[]; technologyOptions: TechnologyOption[] } } = $props()

  onMount(() => sessionStore.init())

  const PHASES: PhaseId[] = ['strategy', 'action', 'status', 'agenda']

  let selectedPlayerId = $state<string | undefined>(undefined)
  let importText = $state('')

  const session = $derived(sessionStore.session)
  const players = $derived(session?.players ?? [])
  const activePlayer = $derived(players.find((player) => player.id === selectedPlayerId) ?? players.find((player) => player.isLocal))

  const factionEntries = $derived<Array<FuzzyEntry<FactionOption>>>(
    data.factionOptions.map((faction) => ({
      id: faction.id,
      label: faction.name,
      secondary: faction.version,
      aliases: [faction.id],
      keywords: [faction.id, faction.version],
      value: faction,
    })),
  )

  const technologyEntries = $derived<Array<FuzzyEntry<TechnologyOption>>>(
    data.technologyOptions.map((technology) => ({
      id: technology.id,
      label: technology.name,
      secondary: [technology.techType, technology.factionName].filter(Boolean).join(' · '),
      keywords: [technology.techType, technology.factionId, technology.factionName].filter(Boolean),
      value: technology,
    })),
  )

  function factionName(id: string | undefined): string {
    if (!id) return 'Faction unknown'
    return data.factionOptions.find((faction) => faction.id === id)?.name ?? id
  }

  function technologyName(id: string): string {
    return data.technologyOptions.find((technology) => technology.id === id)?.name ?? id
  }

  /** Ranks the player's own faction technologies first. */
  function rankForPlayer(player: PlayerState | undefined) {
    return (entry: FuzzyEntry<TechnologyOption>): number => {
      if (!player?.factionId) return 0
      if (entry.value.factionId === player.factionId) return 3
      return entry.value.factionId ? -2 : 0
    }
  }

  function download(): void {
    const payload = sessionStore.exportActive()
    if (!payload || typeof URL === 'undefined') return
    const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${session?.name ?? 'ti4-session'}.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }
</script>

<svelte:head><title>Game · TI4 Lookup</title></svelte:head>

<h1 class="page-title">Game</h1>

{#if sessionStore.loadError}
  <p class="panel warning">{sessionStore.loadError}</p>
{/if}

{#if !session}
  <section class="panel block">
    <p class="muted">
      Only a name is required. Add players, factions, technologies, and map details later — everything stays
      optional and unknown until you record it.
    </p>
    <button type="button" onclick={() => sessionStore.create({ name: 'New game' })}>Start a game</button>
  </section>
{:else}
  <section class="panel block" aria-label="Session">
    <div class="row">
      <label class="grow">
        <span class="field-label">Game name</span>
        <input
          type="text"
          value={session.name}
          onchange={(event) => sessionStore.mutate({ kind: 'RENAME_SESSION', name: event.currentTarget.value })}
        />
      </label>
      <label>
        <span class="field-label">Round</span>
        <input
          type="number"
          min="1"
          value={session.round ?? ''}
          placeholder="—"
          onchange={(event) =>
            sessionStore.mutate({
              kind: 'SET_ROUND',
              round: event.currentTarget.value ? Number(event.currentTarget.value) : undefined,
            })}
        />
      </label>
    </div>

    <div class="row" role="group" aria-label="Phase">
      {#each PHASES as phase (phase)}
        <button
          type="button"
          class="chip"
          aria-pressed={session.phase === phase}
          onclick={() => sessionStore.mutate({ kind: 'SET_PHASE', phase: session.phase === phase ? undefined : phase })}
        >
          {phase}
        </button>
      {/each}
    </div>

    <p class="status muted" aria-live="polite">
      {sessionStore.status === 'error' ? 'Could not save locally.' : 'Saved on this device.'}
      {#if sessionStore.lastAction}· {sessionStore.lastAction}{/if}
    </p>

    <div class="row">
      <button type="button" disabled={!sessionStore.canUndo} onclick={() => sessionStore.undo()}>Undo</button>
      <button type="button" onclick={() => download()}>Export</button>
      <button type="button" onclick={() => sessionStore.create({ name: 'New game' })}>New game</button>
    </div>
  </section>

  <section class="panel block" aria-label="Players">
    <h2 class="section-title">Players</h2>
    <ul class="players">
      {#each players as player (player.id)}
        <li class:local={player.isLocal}>
          <button type="button" class="players__pick" onclick={() => (selectedPlayerId = player.id)}>
            <strong>{factionName(player.factionId)}</strong>
            <span class="muted">
              {player.isLocal ? 'You' : `Seat ${player.seat ?? '—'}`} ·
              {player.technologyIds.length} tech ({player.technologyKnowledge})
            </span>
          </button>
          <a class="players__ref" href={`/game/faction/${player.factionId ?? ''}`} aria-disabled={!player.factionId}>
            Reference
          </a>
          {#if !player.isLocal}
            <button type="button" onclick={() => sessionStore.mutate({ kind: 'SET_LOCAL_PLAYER', playerId: player.id })}>
              This is me
            </button>
          {/if}
          <button type="button" onclick={() => sessionStore.mutate({ kind: 'REMOVE_PLAYER', playerId: player.id })}>
            Remove
          </button>
        </li>
      {/each}
    </ul>

    <FuzzySelect
      entries={factionEntries}
      label="Add a player by faction"
      placeholder="saar, jol, nra…"
      multiAdd
      onselect={(faction) =>
        sessionStore.mutate({
          kind: 'ADD_PLAYER',
          player: { factionId: faction.id, name: faction.name, isLocal: players.length === 0 },
        })}
    />
  </section>

  {#if activePlayer}
    <section class="panel block" aria-label="Technologies">
      <h2 class="section-title">{factionName(activePlayer.factionId)} — technologies</h2>

      <div class="row" role="group" aria-label="Technology knowledge">
        <button
          type="button"
          class="chip"
          aria-pressed={activePlayer.technologyKnowledge === 'partial'}
          onclick={() =>
            sessionStore.mutate({ kind: 'SET_TECHNOLOGY_KNOWLEDGE', playerId: activePlayer.id, knowledge: 'partial' })}
        >
          Partial — more may exist
        </button>
        <button
          type="button"
          class="chip"
          aria-pressed={activePlayer.technologyKnowledge === 'complete'}
          onclick={() =>
            sessionStore.mutate({ kind: 'SET_TECHNOLOGY_KNOWLEDGE', playerId: activePlayer.id, knowledge: 'complete' })}
        >
          Complete list
        </button>
      </div>

      <ul class="tags">
        {#each activePlayer.technologyIds as technologyId (technologyId)}
          <li>
            <button
              type="button"
              class="chip"
              onclick={() =>
                sessionStore.mutate({ kind: 'REMOVE_TECHNOLOGY', playerId: activePlayer.id, technologyId })}
            >
              {technologyName(technologyId)} ✕
            </button>
          </li>
        {/each}
      </ul>

      <FuzzySelect
        entries={technologyEntries}
        label="Record a technology"
        placeholder="chaos, ff2, grav…"
        multiAdd
        rank={rankForPlayer(activePlayer)}
        onselect={(technology) =>
          sessionStore.mutate({ kind: 'ADD_TECHNOLOGY', playerId: activePlayer.id, technologyId: technology.id })}
      />
    </section>
  {/if}
{/if}

<section class="panel block" aria-label="Saved games">
  <h2 class="section-title">Saved games</h2>
  <ul class="saved">
    {#each sessionStore.sessions as entry (entry.id)}
      <li>
        <button type="button" onclick={() => sessionStore.open(entry.id)}>{entry.name}</button>
        <span class="muted">{new Date(entry.updatedAt).toLocaleString()}</span>
        <button type="button" onclick={() => sessionStore.remove(entry.id)}>Delete</button>
      </li>
    {:else}
      <li class="muted">No saved games yet.</li>
    {/each}
  </ul>

  <label class="grow">
    <span class="field-label">Import a backup</span>
    <textarea bind:value={importText} rows="3" placeholder="Paste exported JSON"></textarea>
  </label>
  <button type="button" disabled={!importText.trim()} onclick={() => sessionStore.import(importText)}>Import</button>
</section>

<style>
  .block {
    display: grid;
    gap: var(--space-3);
    margin-bottom: var(--space-4);
    padding: var(--space-4);
  }

  .warning {
    border-color: var(--color-danger);
    padding: var(--space-3);
  }

  .section-title {
    font-size: var(--text-lg);
    margin: 0;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .grow {
    display: grid;
    flex: 1 1 12rem;
    gap: var(--space-1);
  }

  .field-label {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
  }

  label {
    display: grid;
    gap: var(--space-1);
  }

  textarea {
    background: var(--color-bg-elevated);
    border: var(--border-thin);
    border-radius: var(--radius-md);
    color: var(--color-text);
    font: inherit;
    padding: var(--space-2);
    width: 100%;
  }

  .status {
    font-size: var(--text-sm);
    margin: 0;
  }

  .players,
  .saved,
  .tags {
    display: grid;
    gap: var(--space-2);
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .tags {
    grid-auto-flow: row;
    grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
  }

  .players li,
  .saved li {
    align-items: center;
    border-top: var(--border-thin);
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding-top: var(--space-2);
  }

  .players li.local {
    border-left: 3px solid var(--color-primary);
    padding-left: var(--space-2);
  }

  .players__pick {
    background: transparent;
    border: none;
    color: var(--color-text);
    display: grid;
    flex: 1 1 10rem;
    gap: 2px;
    height: auto;
    justify-items: start;
    min-height: var(--tap-target);
    padding: 0;
    text-align: left;
  }

  .players__ref {
    align-items: center;
    border: var(--border-thin);
    border-radius: var(--radius-md);
    color: var(--color-primary);
    display: inline-flex;
    font-size: var(--text-sm);
    min-height: var(--tap-target);
    padding: 0 var(--space-3);
  }

  .players__ref[aria-disabled='true'] {
    color: var(--color-text-subtle);
    pointer-events: none;
  }

  .tags button {
    width: 100%;
  }
</style>
