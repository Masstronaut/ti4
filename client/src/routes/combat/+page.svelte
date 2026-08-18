<script lang="ts">
  import { onMount } from 'svelte'
  import { simulateCombat, type CombatSimulationResult, type CombatUnitInput } from '../../lib/game/combat'
  import { supportedUnitKeysForMode, type CombatMode } from '../../lib/game/combatData'
  import { sessionStore } from '../../lib/session/store.svelte'

  onMount(() => sessionStore.init())

  let mode = $state<CombatMode>('space')
  let simulations = $state(2000)
  let attackerId = $state<string | undefined>(undefined)
  let defenderId = $state<string | undefined>(undefined)
  let attackerCounts = $state<Record<string, number>>({})
  let defenderCounts = $state<Record<string, number>>({})
  let result = $state<CombatSimulationResult | undefined>(undefined)
  let running = $state(false)
  let controller: AbortController | undefined

  const session = $derived(sessionStore.session)
  const players = $derived(session?.players ?? [])
  const attacker = $derived(players.find((entry) => entry.id === attackerId) ?? players.find((entry) => entry.isLocal))
  const defender = $derived(players.find((entry) => entry.id === defenderId) ?? players.find((entry) => entry.id !== attacker?.id))
  const unitKeys = $derived(supportedUnitKeysForMode(mode))

  function adjust(counts: Record<string, number>, key: string, delta: number): Record<string, number> {
    const next = Math.max(0, (counts[key] ?? 0) + delta)
    return { ...counts, [key]: next }
  }

  function unitsFor(counts: Record<string, number>): CombatUnitInput[] {
    return Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([unitKey, count]) => ({ unitKey, count }))
  }

  async function run(): Promise<void> {
    if (!attacker || !defender) return
    controller?.abort()
    controller = new AbortController()
    running = true
    try {
      result = await simulateCombat(
        {
          mode,
          attacker: { playerId: attacker.id, factionId: attacker.factionId, technologies: attacker.technologyIds, units: unitsFor(attackerCounts) },
          defender: { playerId: defender.id, factionId: defender.factionId, technologies: defender.technologyIds, units: unitsFor(defenderCounts) },
          preCombat: { antiFighterBarrage: mode === 'space', spaceCannon: false, bombardment: false },
        },
        { simulations, signal: controller.signal, onProgress: (progress) => (result = progress.partial) },
      )
    } finally {
      running = false
    }
  }

  function percent(value: number): string {
    return `${(value * 100).toFixed(1)}%`
  }
</script>

<svelte:head><title>Combat estimate · TI4 Lookup</title></svelte:head>

<h1 class="page-title">Combat</h1>

{#if !session || players.length < 2}
  <p class="panel note">Add at least two players in <a href="/game">Game</a> to estimate a combat.</p>
{:else}
  <div class="modes" role="group" aria-label="Combat mode">
    <button type="button" class="chip" aria-pressed={mode === 'space'} onclick={() => (mode = 'space')}>Space</button>
    <button type="button" class="chip" aria-pressed={mode === 'ground'} onclick={() => (mode = 'ground')}>Ground</button>
  </div>

  <div class="sides">
    {#each [{ title: 'Attacker', player: attacker, counts: attackerCounts, setId: (id: string) => (attackerId = id), setCounts: (next: Record<string, number>) => (attackerCounts = next) }, { title: 'Defender', player: defender, counts: defenderCounts, setId: (id: string) => (defenderId = id), setCounts: (next: Record<string, number>) => (defenderCounts = next) }] as side (side.title)}
      <section class="panel side">
        <h2 class="section-title">{side.title}</h2>
        <div class="chips">
          {#each players as entry (entry.id)}
            <button type="button" class="chip" aria-pressed={side.player?.id === entry.id} onclick={() => side.setId(entry.id)}>
              {entry.name ?? entry.factionId ?? 'Player'}
            </button>
          {/each}
        </div>

        <ul class="units">
          {#each unitKeys as key (key)}
            <li>
              <span class="units__name">{key}</span>
              <div class="stepper">
                <button type="button" aria-label={`Remove ${key}`} onclick={() => side.setCounts(adjust(side.counts, key, -1))}>−</button>
                <span class="stepper__value">{side.counts[key] ?? 0}</span>
                <button type="button" aria-label={`Add ${key}`} onclick={() => side.setCounts(adjust(side.counts, key, 1))}>+</button>
              </div>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>

  <div class="panel block">
    <label>
      <span class="field-label">Simulations</span>
      <select bind:value={simulations}>
        <option value={500}>500 — fastest</option>
        <option value={2000}>2000 — balanced</option>
        <option value={10000}>10000 — most accurate</option>
      </select>
    </label>
    <div class="chips">
      <button type="button" onclick={() => run()} disabled={running}>{running ? 'Simulating…' : 'Estimate'}</button>
      {#if running}
        <button type="button" onclick={() => controller?.abort()}>Cancel</button>
      {/if}
    </div>
  </div>

  {#if result}
    <section class="panel result" aria-live="polite">
      <p class="headline">
        {attacker?.name ?? 'Attacker'} wins {percent(result.attackerWinProbability)} of simulations.
      </p>
      <p class="muted">
        Defender {percent(result.defenderWinProbability)} · Draw {percent(result.drawProbability)} ·
        {result.simulations} runs · ±{(result.marginOfError * 100).toFixed(1)}pp · seed {result.seed}
        {#if result.partial}· partial{/if}
      </p>
      <p class="muted">Expected rounds: {result.expectedRounds.toFixed(1)}</p>

      <h3 class="sub-title">Most common survivors</h3>
      <ul class="survivors">
        {#each result.survivorDistribution.slice(0, 6) as entry (entry.side + entry.composition)}
          <li>
            <span>{entry.side}: {entry.composition || 'nothing'}</span>
            <span class="muted">{percent(entry.probability)}</span>
          </li>
        {/each}
      </ul>

      {#if result.applied.length > 0}
        <details>
          <summary>Applied effects ({result.applied.length})</summary>
          <ul class="plain">{#each result.applied as item (item)}<li>{item}</li>{/each}</ul>
        </details>
      {/if}

      {#if result.warnings.length > 0}
        <ul class="warnings">
          {#each result.warnings as warning (warning)}<li>{warning}</li>{/each}
        </ul>
      {/if}
    </section>
  {/if}
{/if}

<style>
  .note {
    padding: var(--space-3);
  }

  .note a {
    color: var(--color-primary);
  }

  .modes,
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .modes {
    margin-bottom: var(--space-3);
  }

  .sides {
    display: grid;
    gap: var(--space-3);
    margin-bottom: var(--space-3);
  }

  .side,
  .block,
  .result {
    display: grid;
    gap: var(--space-3);
    padding: var(--space-4);
  }

  .block {
    margin-bottom: var(--space-4);
  }

  .section-title,
  .sub-title {
    font-size: var(--text-lg);
    margin: 0;
  }

  .sub-title {
    font-size: var(--text-md);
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

  .units,
  .survivors,
  .plain,
  .warnings {
    display: grid;
    gap: var(--space-2);
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .units li,
  .survivors li {
    align-items: center;
    border-top: var(--border-thin);
    display: flex;
    gap: var(--space-2);
    justify-content: space-between;
    padding-top: var(--space-2);
  }

  .units__name {
    text-transform: capitalize;
  }

  /* Large touch steppers: unit counts get edited constantly at the table. */
  .stepper {
    align-items: center;
    display: flex;
    gap: var(--space-2);
  }

  .stepper button {
    font-size: var(--text-lg);
    min-height: var(--tap-target);
    min-width: var(--tap-target);
    padding: 0;
  }

  .stepper__value {
    font-family: var(--font-mono);
    min-width: 2ch;
    text-align: center;
  }

  .headline {
    font-size: var(--text-xl);
    font-weight: var(--weight-bold);
    line-height: var(--line-tight);
    margin: 0;
  }

  .result p {
    margin: 0;
  }

  .warnings li {
    color: var(--color-warning);
    font-size: var(--text-sm);
  }

  summary {
    cursor: pointer;
    min-height: var(--tap-target);
    padding: var(--space-2) 0;
  }

  @media (min-width: 45rem) {
    .sides {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
