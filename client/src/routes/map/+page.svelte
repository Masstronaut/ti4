<script lang="ts">
  import { onMount } from 'svelte'
  import { hexToPixel, standardBoardPositions } from '../../lib/game/hex'
  import { completeness, resourceInfluenceBySystem } from '../../lib/game/tiles'
  import { sessionStore } from '../../lib/session/store.svelte'
  import { tileKey, type HexCoord, type HexTile } from '../../lib/session/types'

  onMount(() => sessionStore.init())

  type Overlay = 'none' | 'resources' | 'influence' | 'ownership' | 'structures'

  const SIZE = 40
  const OVERLAYS: Array<{ id: Overlay; label: string }> = [
    { id: 'none', label: 'Plain' },
    { id: 'resources', label: 'Resources' },
    { id: 'influence', label: 'Influence' },
    { id: 'ownership', label: 'Ownership' },
    { id: 'structures', label: 'Structures' },
  ]

  let overlay = $state<Overlay>('none')
  let zoom = $state(1)
  let selectedKey = $state<string | undefined>(undefined)
  let tileIdInput = $state('')

  const session = $derived(sessionStore.session)
  const map = $derived(session?.map ?? { tiles: {} })
  const positions = $derived(standardBoardPositions())
  const progress = $derived(completeness(map, positions))
  const systemValues = $derived(resourceInfluenceBySystem(map))
  const selected = $derived(selectedKey ? map.tiles[selectedKey] : undefined)

  /** Flat-top hex corners, in local pixel space. */
  const CORNERS = Array.from({ length: 6 }, (_, index) => {
    const angle = (Math.PI / 180) * (60 * index)
    return `${(SIZE * Math.cos(angle)).toFixed(2)},${(SIZE * Math.sin(angle)).toFixed(2)}`
  }).join(' ')

  const extent = $derived(
    positions.reduce(
      (bounds, position) => {
        const point = hexToPixel(position, { size: SIZE })
        return {
          minX: Math.min(bounds.minX, point.x - SIZE),
          maxX: Math.max(bounds.maxX, point.x + SIZE),
          minY: Math.min(bounds.minY, point.y - SIZE),
          maxY: Math.max(bounds.maxY, point.y + SIZE),
        }
      },
      { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    ),
  )

  const viewBox = $derived(
    `${extent.minX} ${extent.minY} ${(extent.maxX - extent.minX) / zoom} ${(extent.maxY - extent.minY) / zoom}`,
  )

  function tileAt(position: HexCoord): HexTile | undefined {
    return map.tiles[tileKey(position)]
  }

  function valueFor(position: HexCoord): number | undefined {
    if (overlay !== 'resources' && overlay !== 'influence') return undefined
    const entry = systemValues.find((candidate) => tileKey(candidate.tile.position) === tileKey(position))
    if (!entry) return undefined
    const value = overlay === 'resources' ? entry.resources : entry.influence
    return value.knowledge === 'known' ? value.value : undefined
  }

  /** Heat intensity, deliberately blank when the value was never recorded. */
  function heat(position: HexCoord): string {
    const value = valueFor(position)
    if (value === undefined) return 'transparent'
    const intensity = Math.min(1, value / 6)
    const hue = overlay === 'influence' ? 265 : 175
    return `hsl(${hue} 70% ${20 + intensity * 35}%)`
  }

  function fill(position: HexCoord): string {
    const tile = tileAt(position)
    if (!tile || tile.knowledge === 'unknown') return 'var(--color-bg-elevated)'
    if (tile.knowledge === 'empty') return 'transparent'
    if (overlay === 'resources' || overlay === 'influence') return heat(position)
    if (overlay === 'ownership') {
      const owner = tile.planets.find((planet) => planet.controllerId)?.controllerId
      return owner ? 'var(--color-accent)' : 'var(--color-bg-panel)'
    }
    if (overlay === 'structures') {
      const structures = [...tile.spaceUnits, ...tile.planets.flatMap((planet) => planet.units)].filter((unit) =>
        ['space dock', 'pds'].includes(unit.unitKey),
      )
      return structures.length > 0 ? 'var(--color-secondary)' : 'var(--color-bg-panel)'
    }
    return 'var(--color-bg-panel)'
  }

  function label(position: HexCoord): string {
    const tile = tileAt(position)
    if (!tile || tile.knowledge === 'unknown') return '?'
    if (tile.knowledge === 'empty') return ''
    const value = valueFor(position)
    return value !== undefined ? String(value) : (tile.tileId ?? '·')
  }

  function select(position: HexCoord): void {
    selectedKey = tileKey(position)
    tileIdInput = tileAt(position)?.tileId ?? ''
  }
</script>

<svelte:head><title>Map · TI4 Lookup</title></svelte:head>

<h1 class="page-title">Map</h1>

{#if !session}
  <p class="panel note">The map belongs to a game. <a href="/game">Set one up</a>.</p>
{:else}
  <div class="controls">
    {#each OVERLAYS as option (option.id)}
      <button type="button" class="chip" aria-pressed={overlay === option.id} onclick={() => (overlay = option.id)}>
        {option.label}
      </button>
    {/each}
  </div>

  <p class="progress muted">
    {progress.knownTiles} of {progress.totalPositions} positions recorded ({Math.round(
      progress.completenessRatio * 100,
    )}%). Blank hexes are unknown, not empty.
  </p>

  <div class="zoom">
    <label>
      <span class="visually-hidden">Zoom</span>
      <input type="range" min="0.6" max="2.4" step="0.1" bind:value={zoom} />
    </label>
  </div>

  <div class="board panel">
    <svg {viewBox} role="img" aria-label="Galaxy map" preserveAspectRatio="xMidYMid meet">
      {#each positions as position (tileKey(position))}
        {@const point = hexToPixel(position, { size: SIZE })}
        <g transform={`translate(${point.x} ${point.y})`}>
          <polygon
            points={CORNERS}
            fill={fill(position)}
            stroke={selectedKey === tileKey(position) ? 'var(--color-primary)' : 'var(--color-border)'}
            stroke-width={selectedKey === tileKey(position) ? 3 : 1}
            role="button"
            tabindex="0"
            aria-label={`System ${tileKey(position)} ${tileAt(position)?.tileId ?? 'unknown'}`}
            onclick={() => select(position)}
            onkeydown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                select(position)
              }
            }}
          />
          <text text-anchor="middle" dominant-baseline="central" font-size="16" fill="var(--color-text)">
            {label(position)}
          </text>
        </g>
      {/each}
    </svg>
  </div>

  {#if selectedKey}
    <section class="panel detail">
      <h2 class="section-title">System {selectedKey}</h2>

      <label>
        <span class="field-label">Tile number</span>
        <input
          type="text"
          bind:value={tileIdInput}
          inputmode="numeric"
          placeholder="e.g. 18"
          onchange={() =>
            sessionStore.mutate({
              kind: 'SET_TILE',
              position: selected?.position ?? { q: 0, r: 0 },
              tileId: tileIdInput.trim() || undefined,
            })}
        />
      </label>

      <div class="chips">
        <button
          type="button"
          class="chip"
          onclick={() =>
            sessionStore.mutate({ kind: 'SET_TILE', position: selected?.position ?? { q: 0, r: 0 }, knowledge: 'empty' })}
        >
          Mark empty
        </button>
        <button
          type="button"
          class="chip"
          onclick={() =>
            sessionStore.mutate({ kind: 'SET_TILE', position: selected?.position ?? { q: 0, r: 0 }, knowledge: 'unknown' })}
        >
          Mark unknown
        </button>
      </div>

      {#if selected}
        <h3 class="sub-title">Space area</h3>
        <ul class="plain">
          {#each selected.spaceUnits as unit (unit.id)}
            <li>
              {unit.count} × {unit.unitKey}{unit.upgraded ? ' II' : ''}
              <span class="muted">{session.players.find((player) => player.id === unit.ownerId)?.name ?? 'owner unknown'}</span>
            </li>
          {:else}
            <li class="muted">Nothing recorded.</li>
          {/each}
        </ul>

        <!-- Space docks belong here for the Clan of Saar's Floating Factory. -->
        <div class="chips">
          {#each session.players as player (player.id)}
            <button
              type="button"
              class="chip"
              onclick={() =>
                sessionStore.mutate({
                  kind: 'PLACE_UNITS',
                  position: selected.position,
                  unitKey: 'space dock',
                  ownerId: player.id,
                  count: 1,
                })}
            >
              + dock: {player.name ?? player.factionId ?? 'player'}
            </button>
          {/each}
        </div>

        <h3 class="sub-title">Planets</h3>
        <ul class="plain">
          {#each selected.planets as planet (planet.planetId)}
            <li>
              {planet.planetId}
              <span class="muted">
                {planet.controllerId
                  ? (session.players.find((player) => player.id === planet.controllerId)?.name ?? planet.controllerId)
                  : 'control unknown'}
              </span>
            </li>
          {:else}
            <li class="muted">Nothing recorded.</li>
          {/each}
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

  .controls,
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .controls {
    margin-bottom: var(--space-2);
  }

  .progress {
    font-size: var(--text-sm);
    margin: 0 0 var(--space-2);
  }

  .zoom input {
    width: 100%;
  }

  .board {
    margin-bottom: var(--space-4);
    overflow: hidden;
    padding: var(--space-2);
  }

  svg {
    display: block;
    height: auto;
    touch-action: pan-y pinch-zoom;
    width: 100%;
  }

  polygon {
    cursor: pointer;
  }

  polygon:focus-visible {
    outline: 2px solid var(--color-primary);
  }

  .detail {
    display: grid;
    gap: var(--space-3);
    padding: var(--space-4);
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

  .plain {
    display: grid;
    gap: var(--space-1);
    list-style: none;
    margin: 0;
    padding: 0;
  }
</style>
