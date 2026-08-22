import { flushSync, mount, unmount } from 'svelte'
import { beforeEach, describe, expect, test } from 'vitest'

import MapPage from '../src/routes/map/+page.svelte'
import {
  distance,
  hexToPixel,
  isGeometricAdjacent,
  neighbors,
  pixelToHex,
  ring,
  spiral,
  standardBoardPositions,
  adjacencyState,
} from '../src/lib/game/hex'
import {
  anomalySystems,
  completeness,
  controlledPlanets,
  homeSystems,
  legendaryPlanets,
  planetsWithAttachments,
  resourceInfluenceBySystem,
  spaceDockCountForPlayer,
  structuresForPlayer,
  systemsByPlanetTrait,
  technologySpecialties,
  frontierTokenSystems,
  mecatolRexSystem,
  wormholeSystems,
  knownTiles,
  type MapQueryContext,
} from '../src/lib/game/tiles'
import { applyMutations, type SessionMutation } from '../src/lib/session/mutations'
import { createSession } from '../src/lib/session/schema'
import { sessionStore } from '../src/lib/session/store.svelte'
import { tileKey, type GameSession, type HexCoord, type HexTile, type MapState } from '../src/lib/session/types'

/**
 * Browser-mode coverage for the incremental semantic hex map (ti4lookup-co62).
 * Complements src/lib/game/hex.test.ts by focusing on partial-map honesty
 * (unknown ≠ empty), derived-query integration, and /map route rendering.
 */

const ORIGIN = { q: 0, r: 0 }

const PLAYERS = [
  { id: 'saar', name: 'Allan', factionId: 'saar', isLocal: true },
  { id: 'sol', name: 'Rival', factionId: 'sol' },
]

// Real catalog values: home-planet stats come from public/factions.csv
// ("Arc Prime 4/0", "Wren Terra 2/1", "Jord 4/2"), Mecatol Rex 1/6 and
// Mallice 0/3 cultural-legendary from public/legendary_planets.csv. Tile 18 is
// the printed Mecatol Rex tile used elsewhere in this repo's suites.
const CATALOG: MapQueryContext = {
  planetCatalog: [
    { id: 'mecatol-rex', name: 'Mecatol Rex', resources: 1, influence: 6, legendary: true },
    { id: 'mallice', name: 'Mallice', trait: 'cultural', resources: 0, influence: 3, legendary: true },
    { id: 'jord', name: 'Jord', resources: 4, influence: 2 },
    { id: 'arc-prime', name: 'Arc Prime', resources: 4, influence: 0 },
    { id: 'wren-terra', name: 'Wren Terra', trait: 'industrial', resources: 2, influence: 1 },
    { id: 'vega-minor', name: 'Vega Minor', trait: 'cultural', technologySpecialty: 'green', resources: 1, influence: 2 },
    { id: 'lirta-iv', name: 'Lirta IV', trait: 'hazardous', technologySpecialty: 'red' },
    { id: 'abyz', name: 'Abyz', trait: 'industrial', resources: 2, influence: 1 },
  ],
  tileCatalog: [
    { tileId: '18', mecatol: true },
    { tileId: '34', anomaly: 'asteroid' },
    { tileId: 'jord', homeSystemFactionId: 'sol' },
  ],
}

function buildMap(mutations: SessionMutation[]): MapState {
  return applyMutations(createSession({ players: PLAYERS }), mutations).map
}

/** Tiles are keyed by position, not by their own q/r fields. */
function tileKeys(tiles: HexTile[]): string[] {
  return tiles.map((tile) => tileKey(tile.position))
}

let instance: Record<string, unknown> | null = null

function mountPage(): HTMLElement {
  const target = document.createElement('div')
  document.body.appendChild(target)
  instance = mount(MapPage, { target }) as unknown as Record<string, unknown>
  return target
}

/** Seeds the shared session singleton so onMount's init() keeps this state. */
function seedSession(mutations: SessionMutation[]): GameSession {
  const session = applyMutations(createSession({ players: PLAYERS }), mutations)
  sessionStore.session = session
  sessionStore.ready = true
  return session
}

function findHex(root: ParentNode, key: string): SVGPolygonElement {
  const polygon = Array.from(root.querySelectorAll<SVGPolygonElement>('svg polygon')).find(
    (candidate) => candidate.getAttribute('aria-label')?.startsWith(`System ${key} `),
  )
  expect(polygon, `hex ${key} should be rendered`).toBeTruthy()
  return polygon!
}

function labelText(polygon: Element): string {
  return polygon.parentElement?.querySelector('text')?.textContent ?? ''
}

function pressButton(root: ParentNode, label: string): void {
  const button = Array.from(root.querySelectorAll('button')).find(
    (candidate) => candidate.textContent?.trim() === label,
  )
  expect(button, `button "${label}" should exist`).toBeTruthy()
  button!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  flushSync()
}

beforeEach(() => {
  if (instance) unmount(instance as never)
  instance = null
  document.body.innerHTML = ''
  localStorage.clear()
  sessionStore.session = undefined
  sessionStore.ready = false
})

describe('hex geometry', () => {
  const board = standardBoardPositions()

  test('adjacency is symmetric across every pair on a two-ring sample board', () => {
    const sample = spiral(ORIGIN, 2)
    for (const a of sample) {
      for (const b of sample) {
        expect(isGeometricAdjacent(a, b)).toBe(isGeometricAdjacent(b, a))
      }
      expect(neighbors(a)).toHaveLength(6)
      for (const neighbour of neighbors(a)) {
        expect(distance(a, neighbour)).toBe(1)
      }
    }
  })

  test('the centre touches exactly the six true TI neighbour directions and nothing else', () => {
    const adjacentKeys = new Set(neighbors(ORIGIN).map(tileKey))
    expect(adjacentKeys.size).toBe(6)
    expect(adjacentKeys.has(tileKey({ q: 1, r: 0 }))).toBe(true)
    expect(adjacentKeys.has(tileKey({ q: -1, r: 1 }))).toBe(true)
    expect(adjacentKeys.has(tileKey({ q: 2, r: 0 }))).toBe(false)
    expect(adjacentKeys.has(tileKey({ q: 1, r: 1 }))).toBe(false)
    expect(isGeometricAdjacent(ORIGIN, { q: 0, r: 2 })).toBe(false)
  })

  test('distance is symmetric, self-zero, and obeys the triangle inequality', () => {
    const samples: HexCoord[] = [ORIGIN, { q: 3, r: -2 }, { q: -2, r: -1 }, { q: 1, r: 2 }, { q: -3, r: 0 }]
    for (const a of samples) {
      expect(distance(a, a)).toBe(0)
      for (const b of samples) {
        expect(distance(a, b)).toBe(distance(b, a))
        for (const c of samples) {
          expect(distance(a, c)).toBeLessThanOrEqual(distance(a, b) + distance(b, c))
        }
      }
    }
  })

  test.each([1, 2, 3, 4])('ring %s contains exactly 6·%s unique systems all at that distance', (radius) => {
    const coords = ring(ORIGIN, radius)
    expect(coords).toHaveLength(6 * radius)
    expect(new Set(coords.map(tileKey)).size).toBe(6 * radius)
    for (const coord of coords) expect(distance(ORIGIN, coord)).toBe(radius)
  })

  test('spiral composes rings without duplicates', () => {
    const coords = spiral(ORIGIN, 3)
    expect(coords).toHaveLength(1 + 6 + 12 + 18)
    expect(new Set(coords.map(tileKey)).size).toBe(coords.length)
  })

  test('flat-top projection round-trips representative coordinates exactly', () => {
    const options = { size: 40, origin: { x: 7, y: -3 } }
    const representatives: HexCoord[] = [
      ORIGIN,
      { q: 1, r: 0 },
      { q: 0, r: -3 },
      { q: -3, r: 3 },
      { q: 4, r: -2 },
      { q: -1, r: -2 },
    ]
    for (const coord of representatives) {
      expect(pixelToHex(hexToPixel(coord, options), options)).toEqual(coord)
    }
  })

  test('projection spaces neighbours by one flat-top column and row step', () => {
    const options = { size: 40 }
    const east = hexToPixel({ q: 1, r: 0 }, options)
    const southEast = hexToPixel({ q: 0, r: 1 }, options)
    expect(east.x).toBeCloseTo(options.size * 1.5, 10)
    expect(southEast.y).toBeCloseTo(options.size * Math.sqrt(3), 10)
    expect(hexToPixel(ORIGIN, options)).toEqual({ x: 0, y: 0 })
  })

  test('standard three-ring board centres Mecatol Rex among 37 positions', () => {
    expect(board[0]).toEqual(ORIGIN)
    expect(board).toHaveLength(37)
    expect(new Set(board.map(tileKey)).size).toBe(37)
    expect(board.filter((coord) => distance(ORIGIN, coord) === 1)).toHaveLength(6)
    expect(board.filter((coord) => distance(ORIGIN, coord) === 2)).toHaveLength(12)
    expect(board.filter((coord) => distance(ORIGIN, coord) === 3)).toHaveLength(18)
  })

  test('wormhole-aware adjacency reports adjacent, notAdjacent, and unknown honestly', () => {
    const map = buildMap([
      { kind: 'SET_TILE', position: ORIGIN, tileId: '18' },
      { kind: 'ADD_TOKEN', position: ORIGIN, token: { kind: 'alpha-wormhole' } },
      { kind: 'SET_TILE', position: { q: 3, r: -3 }, tileId: '26' },
      { kind: 'ADD_TOKEN', position: { q: 3, r: -3 }, token: { kind: 'alpha-wormhole' } },
      { kind: 'SET_TILE', position: { q: -3, r: 3 }, tileId: '27' },
      { kind: 'ADD_TOKEN', position: { q: -3, r: 3 }, token: { kind: 'beta-wormhole' } },
    ])

    expect(adjacencyState(map, ORIGIN, { q: 3, r: -3 })).toBe('adjacent')
    expect(adjacencyState(map, ORIGIN, { q: -3, r: 3 })).toBe('notAdjacent')
    // The far endpoint was never recorded, so adjacency cannot be claimed or denied.
    expect(adjacencyState(map, ORIGIN, { q: 0, r: -3 })).toBe('unknown')
  })
})

describe('tiles partial-map semantics', () => {
  test('a fresh map counts every standard position as unknown instead of pretending completion', () => {
    const map = buildMap([])
    const progress = completeness(map)

    expect(progress.knownTiles).toBe(0)
    expect(progress.emptyPositions).toBe(0)
    expect(progress.unknownPositions).toBe(37)
    expect(progress.totalPositions).toBe(37)
    expect(progress.completenessRatio).toBe(0)
    expect(mecatolRexSystem(map, CATALOG)).toMatchObject({
      knowledge: 'unknown',
      value: undefined,
    })
    expect(mecatolRexSystem(map, CATALOG).unknownReasons.join(' ')).toMatch(/not recorded/i)
  })

  test('one recorded tile makes the map useful without demanding the rest', () => {
    let map = buildMap([{ kind: 'SET_TILE', position: ORIGIN, tileId: '18' }])
    expect(completeness(map).knownTiles).toBe(1)
    expect(completeness(map).completenessRatio).toBeGreaterThan(0)
    expect(completeness(map).completenessRatio).toBeLessThan(1)
    expect(knownTiles(map)).toHaveLength(1)
    expect(mecatolRexSystem(map, CATALOG).knowledge).toBe('known')

    // Explicitly marking a position empty is recorded knowledge too.
    map = buildMap([
      { kind: 'SET_TILE', position: ORIGIN, tileId: '18' },
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, knowledge: 'empty' },
    ])
    const progress = completeness(map)
    expect(progress.knownTiles).toBe(1)
    expect(progress.emptyPositions).toBe(1)
    expect(progress.completenessRatio).toBeCloseTo(2 / 37, 10)
  })

  test('replacing a tile updates derived queries in place', () => {
    const mutations: SessionMutation[] = [
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: 'jord' },
    ]
    expect(homeSystems(buildMap(mutations), CATALOG).value.map(({ factionId }) => factionId)).toEqual(['sol'])

    const replaced = buildMap([...mutations.slice(0, 0), { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '34' }])
    const afterReplace = homeSystems(replaced, CATALOG)
    expect(afterReplace.value).toEqual([])
    // Tile 34 is a known catalogue entry, so absence of home data is certain, not unknown.
    expect(afterReplace.knowledge).toBe('known')

    // A tile id outside the catalogue keeps the query honest about what it cannot know.
    const mystery = homeSystems(buildMap([{ kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '99' }]), CATALOG)
    expect(mystery.knowledge).toBe('unknown')
    expect(mystery.unknownReasons.join(' ')).toMatch(/unknown home-system data/i)
  })

  test('trait queries group fixture tiles correctly and stay honest about unrecorded traits', () => {
    const map = buildMap([
      { kind: 'SET_TILE', position: ORIGIN, tileId: '18' },
      { kind: 'ADD_TOKEN', position: ORIGIN, token: { kind: 'frontier' } },
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '20' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 1, r: 0 }, planetId: 'vega-minor', controllerId: 'saar' },
      { kind: 'SET_TILE', position: { q: 0, r: 1 }, tileId: '21' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 0, r: 1 }, planetId: 'abyz', controllerId: 'saar' },
    ])

    const cultural = systemsByPlanetTrait(map, 'cultural', CATALOG)
    expect(cultural.knowledge).toBe('known')
    expect(tileKeys(cultural.value)).toEqual(['1,0'])

    const industrial = systemsByPlanetTrait(map, 'industrial', CATALOG)
    expect(tileKeys(industrial.value)).toEqual(['0,1'])

    // Jord has no trait recorded anywhere: hazard/culture claims must not be fabricated.
    const partialContext: MapQueryContext = {
      planetCatalog: [{ id: 'jord', resources: 4, influence: 2 }],
    }
    const jordOnly = buildMap([
      { kind: 'SET_TILE', position: { q: 2, r: -1 }, tileId: '22' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 2, r: -1 }, planetId: 'jord', controllerId: 'saar' },
    ])
    const hazardous = systemsByPlanetTrait(jordOnly, 'hazardous', partialContext)
    expect(hazardous.knowledge).toBe('unknown')
    expect(hazardous.value).toEqual([])
    expect(hazardous.unknownReasons.join(' ')).toMatch(/unknown trait/i)
  })

  test('system resource and influence totals use printed values and flag missing planets', () => {
    const map = buildMap([
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '23' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 1, r: 0 }, planetId: 'arc-prime', controllerId: 'saar' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 1, r: 0 }, planetId: 'wren-terra', controllerId: 'saar' },
    ])
    const values = resourceInfluenceBySystem(map, CATALOG)
    expect(values).toHaveLength(1)
    expect(values[0].resources).toEqual({ knowledge: 'known', value: 6, unknownReasons: [] })
    expect(values[0].influence.value).toBe(1)

    // Same tile queried against an empty catalogue: totals stay blank-with-reasons, never silently zero.
    const blind = resourceInfluenceBySystem(map, {})
    expect(blind[0].resources.knowledge).toBe('unknown')
    expect(blind[0].influence.knowledge).toBe('unknown')
    expect(blind[0].resources.unknownReasons.join(' ')).toMatch(/arc-prime/)
    expect(blind[0].resources.unknownReasons.join(' ')).toMatch(/wren-terra/)
  })

  test('technology specialties match catalogued planets and admit incomplete data', () => {
    const map = buildMap([
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '24' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 1, r: 0 }, planetId: 'vega-minor', controllerId: 'saar' },
      { kind: 'SET_TILE', position: { q: 0, r: 1 }, tileId: '25' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 0, r: 1 }, planetId: 'lirta-iv', controllerId: 'sol' },
    ])
    const specialties = technologySpecialties(map, CATALOG)
    expect(specialties.knowledge).toBe('known')
    expect(specialties.value.map(({ planet }) => planet.planetId).sort()).toEqual(['lirta-iv', 'vega-minor'])

    const withGap = buildMap([
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '24' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 1, r: 0 }, planetId: 'jord', controllerId: 'saar' },
    ])
    const gappy = technologySpecialties(withGap, {
      planetCatalog: [{ id: 'jord', resources: 4, influence: 2 }],
    })
    expect(gappy.knowledge).toBe('unknown')
    expect(gappy.unknownReasons.join(' ')).toMatch(/technology-specialty/i)
  })

  test('legendary planets surface with or without a catalogue entry', () => {
    const bare = buildMap([
      { kind: 'SET_TILE', position: ORIGIN, tileId: '18' },
      { kind: 'SET_PLANET_CONTROL', position: ORIGIN, planetId: 'mecatol-rex', controllerId: 'sol' },
    ])
    const withoutCatalog = legendaryPlanets(bare, {})
    expect(withoutCatalog.knowledge).toBe('known')
    expect(withoutCatalog.value.map(({ planet }) => planet.planetId)).toEqual(['mecatol-rex'])

    const map = buildMap([
      { kind: 'SET_TILE', position: ORIGIN, tileId: '18' },
      { kind: 'SET_PLANET_CONTROL', position: ORIGIN, planetId: 'mecatol-rex', controllerId: 'sol' },
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '26' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 1, r: 0 }, planetId: 'mallice', controllerId: 'sol' },
      { kind: 'SET_TILE', position: { q: 0, r: 1 }, tileId: '27' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 0, r: 1 }, planetId: 'abyz', controllerId: 'sol' },
    ])
    const legendary = legendaryPlanets(map, CATALOG)
    expect(legendary.knowledge).toBe('known')
    expect(legendary.value.map(({ planet }) => planet.planetId).sort()).toEqual(['mallice', 'mecatol-rex'])
  })

  test('wormhole and frontier tokens are read straight from recorded state', () => {
    const map = buildMap([
      { kind: 'SET_TILE', position: ORIGIN, tileId: '28' },
      { kind: 'ADD_TOKEN', position: ORIGIN, token: { kind: 'gamma-wormhole' } },
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '29' },
      { kind: 'ADD_TOKEN', position: { q: 1, r: 0 }, token: { kind: 'frontier' } },
    ])
    expect(tileKeys(wormholeSystems(map))).toEqual(['0,0'])
    expect(tileKeys(frontierTokenSystems(map))).toEqual(['1,0'])
  })

  test('anomaly queries flag catalogue gaps as unknown rather than claiming no anomalies', () => {
    const map = buildMap([
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '34' },
      { kind: 'SET_TILE', position: { q: 0, r: 1 }, tileId: '30' },
    ])
    const anomalies = anomalySystems(map, CATALOG)
    expect(anomalies.knowledge).toBe('unknown')
    expect(tileKeys(anomalies.value)).toEqual(['1,0'])
    expect(anomalies.unknownReasons.join(' ')).toMatch(/tile 30|unknown anomaly/i)
  })

  test('home systems resolve through the tile catalogue', () => {
    const map = buildMap([
      { kind: 'SET_TILE', position: { q: -2, r: -1 }, tileId: 'jord' },
      { kind: 'PLACE_UNITS', position: { q: -2, r: -1 }, unitKey: 'fighter', ownerId: 'sol', count: 3 },
    ])
    const homes = homeSystems(map, CATALOG)
    expect(homes.knowledge).toBe('known')
    expect(homes.value).toHaveLength(1)
    expect(homes.value[0].factionId).toBe('sol')
    expect(tileKey(homes.value[0].tile.position)).toBe('-2,-1')
  })

  test('control and attachment records answer per-player questions with explicit gaps', () => {
    const map = buildMap([
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '31' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 1, r: 0 }, planetId: 'jord', controllerId: 'saar' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 1, r: 0 }, planetId: 'arc-prime', controllerId: 'sol' },
      { kind: 'SET_TILE', position: { q: 0, r: 1 }, tileId: '32' },
      { kind: 'ADD_ATTACHMENT', position: { q: 0, r: 1 }, planetId: 'vega-minor', attachment: 'demilitarized-zone' },
    ])

    const saarLand = controlledPlanets(map, 'saar', CATALOG)
    expect(saarLand.value.map(({ planet }) => planet.planetId)).toEqual(['jord'])
    // Vega Minor sits recorded but unclaimed; its control stays unknown, never assumed absent.
    expect(saarLand.knowledge).toBe('unknown')
    expect(saarLand.unknownReasons.join(' ')).toMatch(/vega-minor/)

    const attached = planetsWithAttachments(map, CATALOG)
    expect(attached).toHaveLength(1)
    expect(attached[0].planet.planetId).toBe('vega-minor')
    expect(attached[0].planet.attachments).toEqual(['demilitarized-zone'])
  })

  test('Saar space-area docks count as structures while planets-only queries exclude them', () => {
    const map = buildMap([
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '33' },
      { kind: 'PLACE_UNITS', position: { q: 1, r: 0 }, unitKey: 'space dock', ownerId: 'saar', count: 1 },
      { kind: 'SET_TILE', position: { q: 0, r: 1 }, tileId: '35' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 0, r: 1 }, planetId: 'jord', controllerId: 'sol' },
      { kind: 'PLACE_UNITS', position: { q: 0, r: 1 }, planetId: 'jord', unitKey: 'pds', ownerId: 'sol', count: 2 },
    ])

    expect(spaceDockCountForPlayer(map, 'saar')).toEqual({
      knowledge: 'known',
      value: 1,
      unknownReasons: [],
    })

    const saarStructures = structuresForPlayer(map, 'saar').value
    expect(saarStructures).toHaveLength(1)
    expect(saarStructures[0].location).toBe('space')

    const solStructures = structuresForPlayer(map, 'sol').value
    expect(solStructures).toHaveLength(1)
    expect(solStructures[0].location).toBe('planet')
    expect(solStructures[0].count).toBe(2)

    // An ownerless unit keeps plastic queries uncertain instead of attributing it.
    const murky = buildMap([
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '36' },
      { kind: 'PLACE_UNITS', position: { q: 1, r: 0 }, unitKey: 'destroyer', count: 1 },
    ])
    const uncertain = structuresForPlayer(murky, 'saar')
    expect(uncertain.knowledge).toBe('unknown')
    expect(uncertain.value).toEqual([])
    expect(uncertain.unknownReasons.join(' ')).toMatch(/unknown owner/)
  })
})

describe('/map route rendering', () => {
  test('renders the full SVG board with honest blanks before any data is entered', () => {
    seedSession([])
    const root = mountPage()

    const svg = root.querySelector('svg[aria-label="Galaxy map"]')
    expect(svg).toBeTruthy()
    expect(Array.from(svg!.querySelectorAll('polygon'))).toHaveLength(37)

    const progress = root.querySelector('.progress')?.textContent ?? ''
    expect(progress).toContain('0 of 37 positions recorded')
    expect(progress).toContain('(0%)')
    expect(labelText(findHex(root, '0,0'))).toBe('?')
    expect(findHex(root, '0,0').getAttribute('aria-label')).toBe('System 0,0 unknown')
  })

  test('asks for a game when no session exists yet', () => {
    const root = mountPage()
    expect(root.querySelector('.note')?.textContent).toMatch(/map belongs to a game/)
    expect(root.querySelector('svg')).toBeNull()
  })

  test('a single known tile already renders usefully with the completeness indicator', () => {
    seedSession([{ kind: 'SET_TILE', position: ORIGIN, tileId: '18' }])
    const root = mountPage()

    expect(root.querySelector('.progress')?.textContent).toContain('1 of 37 positions recorded')
    const mecatol = findHex(root, '0,0')
    expect(mecatol.getAttribute('aria-label')).toBe('System 0,0 18')
    expect(labelText(mecatol)).toBe('18')
    expect(labelText(findHex(root, '1,0'))).toBe('?')
  })

  test('hexes are keyboard-accessible and Enter opens the detail surface', () => {
    seedSession([{ kind: 'SET_TILE', position: ORIGIN, tileId: '18' }])
    const root = mountPage()

    const mecatol = findHex(root, '0,0')
    expect(mecatol.getAttribute('role')).toBe('button')
    expect(mecatol.getAttribute('tabindex')).toBe('0')
    expect(root.querySelector('.detail')).toBeNull()

    mecatol.focus()
    mecatol.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    flushSync()

    expect(document.activeElement).toBe(mecatol)
    const detail = root.querySelector('.detail')
    expect(detail).toBeTruthy()
    expect(detail?.querySelector('h2')?.textContent).toContain('System 0,0')
  })

  test('tapping a hex selects it and edits are applied to the same tile in place', () => {
    seedSession([
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '34', rotation: 0 },
    ])
    const root = mountPage()
    findHex(root, '1,0').dispatchEvent(new MouseEvent('click', { bubbles: true }))
    flushSync()
    expect(root.querySelector('.detail h2')?.textContent).toContain('System 1,0')

    const input = root.querySelector<HTMLInputElement>('.detail input')
    expect(input).toBeTruthy()
    input!.value = '26'
    input!.dispatchEvent(new Event('input', { bubbles: true }))
    input!.dispatchEvent(new Event('change', { bubbles: true }))
    flushSync()

    const edited = findHex(root, '1,0')
    expect(edited.getAttribute('aria-label')).toBe('System 1,0 26')
    expect(labelText(edited)).toBe('26')

    pressButton(root, 'Mark empty')
    const emptied = findHex(root, '1,0')
    expect(emptied.getAttribute('aria-label')).toBe('System 1,0 unknown')
    expect(labelText(emptied)).toBe('')
    expect(emptied.getAttribute('fill')).toBe('transparent')
  })

  test('overlay chips switch rendered layers including ownership and structures', () => {
    seedSession([
      { kind: 'SET_TILE', position: ORIGIN, tileId: '18' },
      { kind: 'SET_PLANET_CONTROL', position: ORIGIN, planetId: 'mecatol-rex', controllerId: 'saar' },
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '20' },
      { kind: 'SET_PLANET_CONTROL', position: { q: 1, r: 0 }, planetId: 'jord', controllerId: 'sol' },
      { kind: 'SET_TILE', position: { q: 0, r: 1 }, tileId: '21' },
      { kind: 'PLACE_UNITS', position: { q: 0, r: 1 }, unitKey: 'space dock', ownerId: 'saar', count: 1 },
    ])
    const root = mountPage()

    const chips = Array.from(root.querySelectorAll('.controls .chip'))
    expect(chips.map((chip) => chip.textContent?.trim())).toEqual([
      'Plain',
      'Resources',
      'Influence',
      'Ownership',
      'Structures',
    ])

    // Plain view: no ownership or structure highlighting yet.
    expect(findHex(root, '0,0').getAttribute('fill')).toBe('var(--color-bg-panel)')
    expect(chips[0].getAttribute('aria-pressed')).toBe('true')

    pressButton(root, 'Ownership')
    expect(findHex(root, '0,0').getAttribute('fill')).toBe('var(--color-accent)')
    // Jord is controlled by the rival, but this overlay highlights any recorded owner.
    expect(findHex(root, '1,0').getAttribute('fill')).toBe('var(--color-accent)')
    expect(Array.from(root.querySelectorAll('.controls .chip'))[3].getAttribute('aria-pressed')).toBe('true')

    pressButton(root, 'Structures')
    expect(findHex(root, '0,1').getAttribute('fill')).toBe('var(--color-secondary)')
    expect(findHex(root, '0,0').getAttribute('fill')).toBe('var(--color-bg-panel)')

    pressButton(root, 'Plain')
    expect(findHex(root, '0,1').getAttribute('fill')).toBe('var(--color-bg-panel)')
  })

  test('heat maps leave unrecorded values blank instead of rendering zero', () => {
    seedSession([
      { kind: 'SET_TILE', position: ORIGIN, tileId: '18' },
      { kind: 'SET_PLANET_CONTROL', position: ORIGIN, planetId: 'mecatol-rex', controllerId: 'saar' },
      { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '29' },
      { kind: 'ADD_TOKEN', position: { q: 1, r: 0 }, token: { kind: 'frontier' } },
    ])
    const root = mountPage()

    pressButton(root, 'Resources')
    const mecatol = findHex(root, '0,0')
    // Mecatol's values were never recorded here, so the heat layer stays silent.
    expect(mecatol.getAttribute('fill')).toBe('transparent')
    expect(labelText(mecatol)).toBe('18')
    expect(labelText(mecatol)).not.toBe('0')

    pressButton(root, 'Influence')
    expect(findHex(root, '0,0').getAttribute('fill')).toBe('transparent')
  })
})
