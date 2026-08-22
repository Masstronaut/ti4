import { applyMutation, applyMutations } from '../src/lib/session/mutations'
import type { GameSession, HexTile, PlanetState, PlayerState, UnitPlacement } from '../src/lib/session/types'
import { tileKey } from '../src/lib/session/types'
import {
  canScoreObjectivesIgnoringHomeControl,
  evaluateAllPublicObjectives,
  evaluatePublicObjective,
  homePlanetsControlledForScoring,
  type ObjectiveEvaluation,
  type ObjectiveEvaluationContext,
} from '../src/lib/game/objectives'
import {
  factionScoringAbilities,
  homePlanetDefinitions,
  normalizeObjectiveId,
  publicObjectiveById,
  publicObjectives,
  technologyDefinitions,
} from '../src/lib/game/objectiveData'
import { describe, expect, test } from 'vitest'

// ---------------------------------------------------------------------------
// Shared fixtures built strictly from exported session/map types.
// ---------------------------------------------------------------------------

const boardPositions = [
  { q: 0, r: 0 },
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
  { q: 2, r: 0 },
  { q: 2, r: -2 },
  { q: -2, r: 2 },
]

const context: ObjectiveEvaluationContext = {
  boardPositions,
  planetCatalog: [
    { id: 'mecatol-rex', trait: 'cultural', resources: 1, influence: 6, mecatol: true },
    { id: 'jord', trait: 'industrial', resources: 4, influence: 2 },
    { id: 'winnu', trait: 'cultural', resources: 3, influence: 3 },
    { id: 'wellon', trait: 'industrial', resources: 1, influence: 2, technologySpecialty: 'yellow' },
    { id: 'bereg', trait: 'hazardous', resources: 3, influence: 1 },
    { id: 'lirta-iv', trait: 'hazardous', resources: 2, influence: 3, technologySpecialty: 'red' },
    { id: 'ragh', trait: 'hazardous', resources: 2, influence: 1 },
    { id: 'lisis-ii', trait: 'industrial', resources: 1, influence: 0 },
    { id: 'lodor', trait: 'hazardous', resources: 2, influence: 2 },
  ],
  tileCatalog: [{ tileId: 'mecatol', mecatol: true }],
}

function unit(id: string, unitKey: string, ownerId: string | undefined, count = 1): UnitPlacement {
  return { id, unitKey, ownerId, count }
}

function planet(planetId: string, overrides: Partial<PlanetState> = {}): PlanetState {
  return { planetId, attachments: [], units: [], ...overrides }
}

function tile(q: number, r: number, planets: PlanetState[] = [], spaceUnits: UnitPlacement[] = [], tileId?: string): HexTile {
  return { position: { q, r }, tileId, knowledge: 'known', planets, spaceUnits, tokens: [] }
}

function emptyTile(q: number, r: number): HexTile {
  return { position: { q, r }, knowledge: 'empty', planets: [], spaceUnits: [], tokens: [] }
}

function player(overrides: Partial<PlayerState> = {}, id = 'p1'): PlayerState {
  return {
    id,
    name: `Player ${id}`,
    isLocal: id === 'p1',
    factionId: 'sol',
    technologyIds: [],
    technologyKnowledge: 'complete',
    components: [],
    scoredObjectiveIds: [],
    ...overrides,
  }
}

/** Records every context board position that is neither provided nor listed as a deliberate gap. */
function board(specific: HexTile[], gaps: string[] = []): HexTile[] {
  const byKey = new Map(specific.map((entry) => [tileKey(entry.position), entry]))
  const gapKeys = new Set(gaps)
  const fillers = boardPositions
    .filter((position) => {
      const key = tileKey(position)
      return !byKey.has(key) && !gapKeys.has(key)
    })
    .map((position) => emptyTile(position.q, position.r))
  return [...specific, ...fillers]
}

function session(players: PlayerState[], tiles: HexTile[]): GameSession {
  return {
    id: 's',
    name: 'objectives test',
    schemaVersion: 2,
    createdAt: '2026-08-21T00:00:00.000Z',
    updatedAt: '2026-08-21T00:00:00.000Z',
    ruleset: { prophecyOfKings: true, thundersEdge: false, twilightsFall: false, codices: [] },
    players,
    map: { tiles: Object.fromEntries(tiles.map((entry) => [tileKey(entry.position), entry])) },
    decks: { exploration: [] },
    revealedObjectives: [],
    globalComponents: [],
    log: [],
  }
}

function evaluate(objectiveId: string, players: PlayerState[], tiles: HexTile[], gaps: string[] = []): ObjectiveEvaluation {
  return evaluatePublicObjective(session(players, board(tiles, gaps)), players[0]!.id, objectiveId, context)
}

const sortedKeys = (keys: readonly string[]) => [...keys].sort()

// ---------------------------------------------------------------------------
// Dataset completeness and validation
// ---------------------------------------------------------------------------

describe('objective dataset', () => {
  test('contains all 40 public objectives split 20/20 across stages with provenance', () => {
    expect(publicObjectives).toHaveLength(40)
    const stage1 = publicObjectives.filter((objective) => objective.stage === 'stage 1 public')
    const stage2 = publicObjectives.filter((objective) => objective.stage === 'stage 2 public')
    expect(stage1).toHaveLength(20)
    expect(stage2).toHaveLength(20)

    for (const objective of publicObjectives) {
      expect(normalizeObjectiveId(objective.name)).toBe(objective.id)
      expect(publicObjectiveById.get(objective.id)).toBe(objective)
      expect(objective.condition.length).toBeGreaterThan(0)
      expect(objective.whenToScore).toBe('status phase')
      expect(['base game', 'pok']).toContain(objective.version)
      expect(objective.points).toBe(objective.stage === 'stage 1 public' ? 1 : 2)
      expect(Object.keys(objective.requirement).length).toBeGreaterThan(0)
    }

    expect(new Set(publicObjectives.map((objective) => objective.id)).size).toBe(40)
  })

  test('preserves original rules text, points and version from objectives.csv', () => {
    const byName = (name: string) => {
      const found = publicObjectiveById.get(normalizeObjectiveId(name))
      expect(found, name).toBeDefined()
      return found!
    }

    expect(byName('Corner the Market').condition).toBe('Control 4 planets that each have the same planet trait .')
    expect(byName("Intimidate Council").condition).toBe(
      "Have 1 or more ships in 2 systems that are adjacent to Mecatol Rex's System.",
    )
    expect(byName('Amass wealth').condition).toBe('Spend 3 influence , 3 resources , and 3 trade goods .')
    expect(byName('Amass wealth').version).toBe('pok')
    expect(byName('Make History').condition).toBe(
      'Have units in 2 systems that contain legendary planets , Mecatol Rex , or anomalies .',
    )
    expect(byName('Rule Distant Lands').condition).toBe(
      "Control 2 planets that are each in or adjacent to a different, other player's home system .",
    )
    expect(byName('Corner the Market').points).toBe(1)
    expect(byName('Unify the Colonies').points).toBe(2)
    expect(byName('Unify the Colonies').stage).toBe('stage 2 public')
    expect(byName('Sway the Council').version).toBe('base game')
  })

  test('every requirement kind in the vocabulary is used by at least one definition', () => {
    const kinds = new Set(publicObjectives.map((objective) => objective.requirement.kind))
    const expected = [
      'sameTraitPlanets',
      'unitUpgradeTechnologies',
      'technologyColorSets',
      'spend',
      'nonHomePlanets',
      'technologySpecialtyPlanets',
      'shipsAdjacentToMecatol',
      'structures',
      'attachmentPlanets',
      'flagshipOrWarSun',
      'unitSystemsWithoutPlanets',
      'landmarkSystemsWithUnits',
      'edgeSystemsWithUnits',
      'morePlanetsThanNeighbors',
      'nonFighterShipsInSystem',
      'planetInAnotherHomeSystem',
      'flagshipOrWarSunAtLandmark',
      'planetsAdjacentToDifferentHomeSystems',
    ]
    for (const kind of expected) expect(kinds.has(kind as never), kind).toBe(true)
  })

  test('technology definitions classify colors and unit upgrades including faction-specific techs', () => {
    const byId = (id: string) => technologyDefinitions.find((technology) => technology.id === id)

    expect(byId('sarween-tools')?.color).toBe('yellow')
    expect(byId('sarween-tools')?.unitUpgrade).toBe(false)
    expect(byId('neural-motivator')?.color).toBe('green')
    expect(byId('carrier-ii')?.unitUpgrade).toBe(true)
    expect(byId('war-sun')?.unitUpgrade).toBe(true)
    expect(byId('floating-factory-ii')).toMatchObject({ factionId: 'saar', unitUpgrade: true })
    expect(byId('prototype-war-sun-ii')).toMatchObject({ factionId: 'muaat', unitUpgrade: true })
  })

  test('Saar Nomadic scoring ability and home planets come from data, not hardcoding', () => {
    expect(factionScoringAbilities).toContainEqual({ factionId: 'saar', ignoreHomePlanetControlForScoring: true })
    const saarHomes = homePlanetDefinitions.find((entry) => entry.factionId === 'saar')
    expect(saarHomes?.planetIds).toEqual(['lisis-ii', 'ragh'])
  })
})

// ---------------------------------------------------------------------------
// Coverage matrix: qualifying / nonqualifying / incomplete state per objective
// ---------------------------------------------------------------------------

interface Scenario {
  players?: Partial<PlayerState>[]
  tiles?: HexTile[]
  /** Tile keys intentionally left unrecorded. */
  gaps?: string[]
  expect: {
    evidenceIds?: string[]
    evidenceExcludes?: string[]
    highlightSystemKeys?: string[]
    missingFactIncludes?: string[]
    remainingIncludes?: string[]
  }
}

interface MatrixRow {
  objectiveId: string
  qualifying: Scenario
  nonqualifying: Scenario
  incomplete: Scenario
}

function runScenario(row: MatrixRow, scenario: Scenario): ObjectiveEvaluation {
  const players = (scenario.players ?? [{}]).map((overrides, index) =>
    player({ commandTokens: { tactics: 3, strategy: 2 }, tradeGoods: 9, ...overrides }, index === 0 ? 'p1' : `p${index + 1}`),
  )
  const tiles = board(scenario.tiles ?? [], scenario.gaps)
  return evaluatePublicObjective(session(players, tiles), 'p1', row.objectiveId, context)
}

const matrix: MatrixRow[] = [
  // --- Technology color objective ------------------------------------------
  {
    objectiveId: 'diversify-research',
    qualifying: {
      players: [{ technologyIds: ['gravity-drive', 'fleet-logistics', 'neural-motivator', 'psychoarchaeology'] }],
      expect: {
        evidenceIds: ['gravity-drive', 'fleet-logistics', 'neural-motivator', 'psychoarchaeology'],
        highlightSystemKeys: [],
      },
    },
    nonqualifying: {
      players: [{ technologyIds: ['gravity-drive', 'neural-motivator'] }],
      expect: { remainingIncludes: ['more technology color set'], evidenceIds: [] },
    },
    incomplete: {
      players: [{ technologyIds: ['gravity-drive'], technologyKnowledge: 'partial' }],
      expect: { missingFactIncludes: ['Technology list is partial'] },
    },
  },

  // --- Unit-upgrade objective (Develop Weaponry) ----------------------------
  {
    objectiveId: 'develop-weaponry',
    qualifying: {
      players: [
        { factionId: 'saar', technologyIds: ['carrier-ii', 'floating-factory-ii', 'sarween-tools'] },
      ],
      expect: { evidenceIds: ['carrier-ii', 'floating-factory-ii'], evidenceExcludes: ['sarween-tools'] },
    },
    nonqualifying: {
      players: [{ technologyIds: ['sarween-tools', 'gravity-drive'] }],
      expect: { remainingIncludes: ['2 more unit upgrade technology'] },
    },
    incomplete: {
      players: [{ factionId: 'saar', technologyIds: ['carrier-ii'], technologyKnowledge: 'partial' }],
      expect: { missingFactIncludes: ['Technology list is partial'] },
    },
  },

  // --- Spend-value objective -------------------------------------------------
  {
    objectiveId: 'negotiate-trade-routes',
    qualifying: {
      players: [{ tradeGoods: 5 }],
      expect: {},
    },
    nonqualifying: {
      players: [{ tradeGoods: 3 }],
      expect: { remainingIncludes: ['2 more trade goods'] },
    },
    incomplete: {
      players: [{ tradeGoods: undefined }],
      expect: { missingFactIncludes: ['Trade goods are not recorded'] },
    },
  },

  // --- Trait planet objective (Corner the Market) ----------------------------
  {
    objectiveId: 'corner-the-market',
    qualifying: {
      tiles: [
        tile(0, 0, [planet('ragh', { controllerId: 'p1' })]),
        tile(1, 0, [planet('bereg', { controllerId: 'p1' })]),
        tile(0, -1, [planet('lirta-iv', { controllerId: 'p1' })]),
        tile(1, -1, [planet('lodor', { controllerId: 'p1' })]),
      ],
      expect: { highlightSystemKeys: ['0,-1', '0,0', '1,-1', '1,0'] },
    },
    nonqualifying: {
      tiles: [
        tile(0, 0, [planet('ragh', { controllerId: 'p1' })]),
        tile(1, 0, [planet('bereg', { controllerId: 'p1' })]),
        tile(0, -1, [planet('lirta-iv', { controllerId: 'p1' })]),
        tile(1, -1, [planet('wellon', { controllerId: 'p1' })]),
      ],
      expect: { remainingIncludes: ['1 more matching-trait planet'] },
    },
    incomplete: {
      tiles: [
        tile(0, 0, [planet('ragh', { controllerId: 'p1' })]),
        tile(1, 0, [planet('bereg', { controllerId: 'p1' })]),
        tile(0, -1, [planet('lirta-iv', { controllerId: 'p1' })]),
        tile(1, -1, [planet('mystery-ix', { controllerId: 'p1' })]),
      ],
      expect: { missingFactIncludes: ['unknown trait data'] },
    },
  },

  // --- Attachment objective (Discover Lost Outposts) -------------------------
  {
    objectiveId: 'discover-lost-outposts',
    qualifying: {
      tiles: [
        tile(1, 0, [planet('wellon', { controllerId: 'p1', attachments: ['demilitarized-zone'] })]),
        tile(1, -1, [planet('bereg', { controllerId: 'p1', attachments: ['dyson-sphere'] })]),
      ],
      expect: { evidenceIds: ['wellon', 'bereg'], highlightSystemKeys: ['1,-1', '1,0'] },
    },
    nonqualifying: {
      tiles: [
        tile(1, 0, [planet('wellon', { controllerId: 'p1', attachments: ['demilitarized-zone'] })]),
        tile(1, -1, [planet('bereg', { controllerId: 'p1' })]),
      ],
      expect: { remainingIncludes: ['1 more qualifying planet'], evidenceIds: ['wellon'] },
    },
    incomplete: {
      tiles: [
        tile(1, 0, [planet('wellon', { attachments: ['demilitarized-zone'] })]),
        tile(1, -1, [planet('bereg', { controllerId: 'p1', attachments: ['dyson-sphere'] })]),
      ],
      expect: { missingFactIncludes: ['Planet wellon has unknown controller'] },
    },
  },

  // --- Planet-only structure objective (Improve Infrastructure) ---------------
  {
    objectiveId: 'improve-infrastructure',
    qualifying: {
      players: [{ factionId: 'saar' }],
      tiles: [
        tile(0, 0, [planet('lisis-ii', { controllerId: 'p2' }), planet('ragh', { controllerId: 'p2' })], [unit('home-pds', 'pds', 'p1')]),
        tile(1, 0, [planet('wellon', { controllerId: 'p1', units: [unit('pds-a', 'pds', 'p1')] })]),
        tile(1, -1, [planet('bereg', { controllerId: 'p1', units: [unit('pds-b', 'pds', 'p1')] })]),
        tile(0, -1, [planet('lirta-iv', { controllerId: 'p1', units: [unit('pds-c', 'pds', 'p1')] })]),
        tile(0, 1, [], [unit('dock-space', 'space dock', 'p1')]),
      ],
      expect: {
        highlightSystemKeys: ['1,-1', '0,-1', '1,0'],
        evidenceExcludes: ['dock-space'],
        missingFactIncludes: ['Space-area structures are recorded but this objective requires structures on planets'],
      },
    },
    nonqualifying: {
      players: [{ factionId: 'saar' }],
      tiles: [
        tile(1, 0, [planet('wellon', { controllerId: 'p1', units: [unit('pds-a', 'pds', 'p1')] })]),
        tile(1, -1, [planet('bereg', { controllerId: 'p1', units: [unit('pds-b', 'pds', 'p1')] })]),
      ],
      expect: { remainingIncludes: ['1 more planetary structure'] },
    },
    incomplete: {
      players: [{ factionId: 'saar' }],
      tiles: [
        tile(1, 0, [planet('wellon', { controllerId: 'p1', units: [unit('pds-a', 'pds', 'p1')] })]),
        tile(1, -1, [planet('bereg', { controllerId: 'p1', units: [unit('pds-b', 'pds', 'p1')] })]),
        tile(0, -1, [planet('lirta-iv', { units: [unit('pds-x', 'pds', undefined)] })]),
      ],
      expect: { missingFactIncludes: ['unknown owner'] },
    },
  },

  // --- General structure objective (Build Defenses, Saar docks included) ------
  {
    objectiveId: 'build-defenses',
    qualifying: {
      players: [{ factionId: 'saar' }],
      tiles: [
        tile(1, 0, [planet('wellon', { controllerId: 'p1', units: [unit('pds-a', 'pds', 'p1')] })]),
        tile(0, 1, [], [unit('dock-1', 'space dock', 'p1')]),
        tile(-1, 0, [], [unit('dock-2', 'space dock', 'p1')]),
        tile(-1, 1, [], [unit('dock-3', 'space dock', 'p1')]),
      ],
      expect: { evidenceIds: ['dock-1', 'dock-2', 'dock-3', 'pds-a'] },
    },
    nonqualifying: {
      players: [{ factionId: 'saar' }],
      tiles: [
        tile(1, 0, [planet('wellon', { controllerId: 'p1', units: [unit('pds-a', 'pds', 'p1')] })]),
        tile(0, 1, [], [unit('dock-1', 'space dock', 'p1')]),
        tile(-1, 0, [], [unit('dock-2', 'space dock', 'p1')]),
      ],
      expect: { remainingIncludes: ['1 more structure'] },
    },
    incomplete: {
      players: [{ factionId: 'saar' }],
      tiles: [
        tile(1, 0, [planet('wellon', { controllerId: 'p1', units: [unit('pds-a', 'pds', 'p1')] })]),
        tile(0, 1, [], [unit('dock-1', 'space dock', 'p1')]),
        tile(-1, 0, [], [unit('dock-x', 'space dock', undefined)]),
      ],
      expect: { missingFactIncludes: ['unknown owner'] },
    },
  },

  // --- Geographic adjacency objective (Intimidate Council) --------------------
  {
    objectiveId: 'intimidate-council',
    qualifying: {
      tiles: [
        tile(0, 0, [planet('mecatol-rex')], [], 'mecatol'),
        tile(1, 0, [], [unit('cruiser-1', 'cruiser', 'p1')]),
        tile(0, -1, [], [unit('destroyer-1', 'destroyer', 'p1')]),
      ],
      expect: { highlightSystemKeys: ['0,-1', '1,0'] },
    },
    nonqualifying: {
      tiles: [
        tile(0, 0, [planet('mecatol-rex')], [], 'mecatol'),
        tile(2, -2, [], [unit('cruiser-1', 'cruiser', 'p1')]),
        tile(2, 0, [], [unit('destroyer-1', 'destroyer', 'p1')]),
      ],
      expect: { highlightSystemKeys: [], remainingIncludes: ['2 more adjacent system with ships'] },
    },
    incomplete: {
      tiles: [
        tile(0, 0, [planet('mecatol-rex')], [], 'mecatol'),
        tile(1, 0, [], [unit('destroyer-1', 'destroyer', 'p1')]),
      ],
      gaps: ['0,-1'],
      expect: { missingFactIncludes: ['System 0,-1 is not recorded'] },
    },
  },

  // --- Geographic edge/distance objective (Populate the Outer Rim) ------------
  {
    objectiveId: 'populate-the-outer-rim',
    qualifying: {
      tiles: [
        tile(2, 0, [], [unit('f-1', 'fighter', 'p1')]),
        tile(2, -2, [], [unit('f-2', 'fighter', 'p1')]),
        tile(-2, 2, [], [unit('f-3', 'fighter', 'p1')]),
      ],
      expect: { highlightSystemKeys: ['-2,2', '2,-2', '2,0'] },
    },
    nonqualifying: {
      tiles: [
        tile(2, 0, [], [unit('f-1', 'fighter', 'p1')]),
        tile(2, -2, [], [unit('f-2', 'fighter', 'p1')]),
        tile(1, 0, [], [unit('f-3', 'fighter', 'p1')]),
      ],
      expect: { remainingIncludes: ['1 more edge system with units'] },
    },
    incomplete: {
      tiles: [
        tile(2, 0, [], [unit('f-1', 'fighter', 'p1')]),
        tile(2, -2, [], [unit('f-2', 'fighter', 'p1')]),
      ],
      gaps: ['-2,2'],
      expect: { missingFactIncludes: ['System -2,2 is not recorded'] },
    },
  },

  // --- Ships-in-one-system objective (Raise a Fleet) ---------------------------
  {
    objectiveId: 'raise-a-fleet',
    qualifying: {
      tiles: [tile(1, 0, [], [unit('cruisers', 'cruiser', 'p1', 5)])],
      expect: { highlightSystemKeys: ['1,0'] },
    },
    nonqualifying: {
      tiles: [
        tile(1, 0, [], [unit('cruisers-a', 'cruiser', 'p1', 3), unit('fighters', 'fighter', 'p1', 4)]),
        tile(0, -1, [], [unit('cruisers-b', 'cruiser', 'p1', 3)]),
      ],
      expect: { highlightSystemKeys: [], remainingIncludes: ['2 more non-fighter ship'] },
    },
    incomplete: {
      // A fleet could sit unrecorded in the gap; unknown plastic must never read as absent.
      tiles: [tile(1, 0, [], [unit('cruisers-a', 'cruiser', 'p1', 3)])],
      gaps: ['0,-1'],
      expect: { missingFactIncludes: ['System 0,-1 is not recorded'] },
    },
  },

  // --- Other-player home system objective (Conquer the Weak) -------------------
  {
    objectiveId: 'conquer-the-weak',
    qualifying: {
      players: [{ factionId: 'hacan' }],
      tiles: [tile(1, 0, [planet('jord', { controllerId: 'p1' })])],
      expect: { evidenceIds: ['jord'], highlightSystemKeys: ['1,0'] },
    },
    nonqualifying: {
      players: [{ factionId: 'hacan' }],
      tiles: [tile(1, 0, [planet('wellon', { controllerId: 'p1' })])],
      expect: { evidenceIds: [] },
    },
    incomplete: {
      players: [{ factionId: 'hacan' }],
      tiles: [tile(1, 0, [planet('winnu')])],
      expect: { missingFactIncludes: ['Planet winnu has unknown controller'] },
    },
  },
]

describe('coverage matrix: qualifying / nonqualifying / incomplete fixtures', () => {
  for (const row of matrix) {
    test(`${row.objectiveId}: qualifying fixture is satisfied`, () => {
      const result = runScenario(row, row.qualifying)
      expect(result.status, JSON.stringify(result.missingFacts)).toBe('satisfied')
      if (row.qualifying.expect.evidenceIds) {
        expect(sortedKeys(result.evidence.map((entry) => entry.id))).toEqual(sortedKeys(row.qualifying.expect.evidenceIds))
      }
      if (row.qualifying.expect.evidenceExcludes) {
        for (const excluded of row.qualifying.expect.evidenceExcludes) {
          expect(result.evidence.map((entry) => entry.id)).not.toContain(excluded)
        }
      }
      if (row.qualifying.expect.highlightSystemKeys) {
        expect(sortedKeys(result.highlightSystemKeys)).toEqual(sortedKeys(row.qualifying.expect.highlightSystemKeys))
      }
    })

    test(`${row.objectiveId}: nonqualifying fixture is definitively unsatisfied`, () => {
      const result = runScenario(row, row.nonqualifying)
      expect(result.status, JSON.stringify(result.missingFacts)).toBe('notSatisfied')
      expect(result.missingFacts, 'complete data must leave no missing facts').toEqual([])
      if (row.nonqualifying.expect.remainingIncludes) {
        for (const fragment of row.nonqualifying.expect.remainingIncludes) {
          expect(result.remaining.some((entry) => entry.includes(fragment)), `${fragment}`).toBe(true)
        }
      }
    })

    test(`${row.objectiveId}: incomplete fixture is indeterminate, never silently absent`, () => {
      const result = runScenario(row, row.incomplete)
      expect(result.status, JSON.stringify(result.missingFacts)).toBe('unknown')
      expect(result.missingFacts.length).toBeGreaterThan(0)
      if (row.incomplete.expect.missingFactIncludes) {
        for (const fragment of row.incomplete.expect.missingFactIncludes) {
          expect(result.missingFacts.some((fact) => fact.includes(fragment)), fragment).toBe(true)
        }
      }
    })
  }
})

// ---------------------------------------------------------------------------
// Technology semantics beyond the matrix
// ---------------------------------------------------------------------------

describe('technology objectives', () => {
  test('war sun counts as a unit upgrade for Develop Weaponry', () => {
    const result = evaluate('develop-weaponry', [player({ technologyIds: ['war-sun', 'dreadnought-ii'] })], [])
    expect(result.status).toBe('satisfied')
    expect(result.evidence.map((entry) => entry.id)).toContain('war-sun')
  })

  test('Master the Sciences needs two technologies in each of four colors', () => {
    const full = player({
      technologyIds: [
        'gravity-drive', 'fleet-logistics',
        'neural-motivator', 'psychoarchaeology',
        'ai-development-algorithm', 'assault-cannon',
        'sarween-tools', 'integrated-economy',
      ],
    })
    const satisfied = evaluate('master-the-sciences', [full], [])
    expect(satisfied.status).toBe('satisfied')
    expect(satisfied.evidence).toHaveLength(8)

    const shortOneColor = player({
      technologyIds: [
        'gravity-drive', 'fleet-logistics',
        'neural-motivator', 'psychoarchaeology',
        'ai-development-algorithm',
        'sarween-tools', 'integrated-economy',
      ],
    })
    const unsatisfied = evaluate('master-the-sciences', [shortOneColor], [])
    expect(unsatisfied.status).toBe('notSatisfied')
    expect(unsatisfied.remaining[0]).toContain('1 more')
  })

  test('partial knowledge keeps satisfied technology objectives satisfied', () => {
    const result = evaluate('diversify-research', [
      player({
        technologyIds: ['gravity-drive', 'fleet-logistics', 'neural-motivator', 'psychoarchaeology'],
        technologyKnowledge: 'partial',
      }),
    ], [])
    expect(result.status).toBe('satisfied')
    expect(result.missingFacts).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// Saar structures and Nomadic scoring
// ---------------------------------------------------------------------------

describe('Saar semantics', () => {
  test('general structure queries include Saar space-area docks', () => {
    const p1 = player({ factionId: 'saar' })
    const game = session([p1], board([
      tile(0, 1, [], [unit('dock-1', 'space dock', 'p1')]),
      tile(-1, 0, [], [unit('dock-2', 'space dock', 'p1')]),
      tile(-1, 1, [], [unit('dock-3', 'space dock', 'p1')]),
      tile(0, -1, [], [unit('dock-4', 'space dock', 'p1')]),
    ]))
    const result = evaluatePublicObjective(game, 'p1', 'build-defenses', context)
    expect(result.status).toBe('satisfied')
    expect(result.evidence.every((entry) => entry.label.includes('in space area'))).toBe(true)
  })

  test('Nomadic removes home-planet control as a scoring gate via faction ability data', () => {
    const saarPlayer = player({ factionId: 'saar' })
    const solPlayer = player({ factionId: 'sol' })
    expect(canScoreObjectivesIgnoringHomeControl(saarPlayer)).toBe(true)
    expect(canScoreObjectivesIgnoringHomeControl(solPlayer)).toBe(false)
    expect(canScoreObjectivesIgnoringHomeControl(player({ factionId: undefined }))).toBe(false)

    const saarGame = session([saarPlayer, player({}, 'p2')], board([
      tile(0, 0, [planet('lisis-ii', { controllerId: 'p2' }), planet('ragh', { controllerId: 'p2' })]),
    ]))
    const solGame = session([solPlayer, player({}, 'p2')], board([
      tile(0, 0, [planet('jord', { controllerId: 'p2' })]),
    ]))
    const unknownGame = session([player({ factionId: undefined }), player({}, 'p2')], [])

    expect(homePlanetsControlledForScoring(saarGame, saarPlayer)).toBe('satisfied')
    expect(homePlanetsControlledForScoring(solGame, solPlayer)).toBe('notSatisfied')
    expect(homePlanetsControlledForScoring(unknownGame, unknownGame.players[0]!)).toBe('unknown')
  })

  test('evaluation never blocks on home-system control for the Clan of Saar', () => {
    const p1 = player({ factionId: 'saar', technologyIds: ['carrier-ii', 'floating-factory-ii'] })
    const game = session([p1, player({}, 'p2')], board([
      tile(0, 0, [planet('lisis-ii', { controllerId: 'p2' }), planet('ragh', { controllerId: 'p2' })]),
    ]))
    const result = evaluatePublicObjective(game, 'p1', 'develop-weaponry', context)
    expect(result.status).toBe('satisfied')
    expect(result.missingFacts.some((fact) => fact.toLowerCase().includes('home'))).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Partial-state semantics probes
// ---------------------------------------------------------------------------

describe('partial-state semantics', () => {
  test('an unowned structure makes structure counts indeterminate even with enough owned ones', () => {
    const p1 = player()
    const game = session([p1], board([
      tile(1, 0, [planet('wellon', { controllerId: 'p1', units: [unit('pds-a', 'pds', 'p1'), unit('pds-b', 'pds', 'p1')] })]),
      tile(0, 1, [], [unit('dock-1', 'space dock', 'p1'), unit('dock-x', 'pds', undefined)]),
    ]))
    const result = evaluatePublicObjective(game, 'p1', 'build-defenses', context)
    expect(result.status).toBe('unknown')
    expect(result.missingFacts.some((fact) => fact.includes('unknown owner'))).toBe(true)
  })

  test('unrecorded systems make flagship-on-board objectives indeterminate (Engineer a Marvel)', () => {
    const p1 = player()
    const game = session([p1], board([tile(0, 0, [planet('jord', { controllerId: 'p1' })])], ['1,-1']))
    const result = evaluatePublicObjective(game, 'p1', 'engineer-a-marvel', context)
    expect(result.status, JSON.stringify(result.missingFacts)).toBe('unknown')
    expect(result.missingFacts.some((fact) => fact.includes('1,-1'))).toBe(true)
  })

  test('unrecorded systems make single-system fleet counts indeterminate (Raise a Fleet)', () => {
    const p1 = player()
    const game = session([p1], board([tile(1, 0, [], [unit('cruiser', 'cruiser', 'p1', 3)])], ['0,1']))
    const result = evaluatePublicObjective(game, 'p1', 'raise-a-fleet', context)
    expect(result.status, JSON.stringify(result.missingFacts)).toBe('unknown')
  })

  test('uncontrolled spend sources stay indeterminate while fully known shortfalls are definitive', () => {
    const p1 = player()
    const unknownController = session([p1], board([
      tile(1, 0, [planet('jord')]),
    ]))
    const erectUnknown = evaluatePublicObjective(unknownController, 'p1', 'erect-a-monument', context)
    expect(erectUnknown.status).toBe('unknown')
    expect(erectUnknown.missingFacts.some((fact) => fact.includes('Planet jord has unknown controller'))).toBe(true)

    const p2 = player({ tradeGoods: 0 }, 'p2')
    const completeData = session([player({ tradeGoods: 0, commandTokens: { tactics: 1, strategy: 1 } }), p2], board([
      tile(1, 0, [planet('wellon', { controllerId: 'p1' })]),
    ]))
    const swayDefinitive = evaluatePublicObjective(completeData, 'p1', 'sway-the-council', context)
    expect(swayDefinitive.status).toBe('notSatisfied')
    expect(swayDefinitive.remaining.join(' ')).toContain('influence')
  })
})

// ---------------------------------------------------------------------------
// Recorded scoring vs inferred eligibility, and manual scoring
// ---------------------------------------------------------------------------

describe('recorded scoring and manual scoring', () => {
  test('recorded scoring survives lost eligibility', () => {
    const p1 = player({ scoredObjectiveIds: ['Develop Weaponry'] })
    const result = evaluate('develop-weaponry', [p1], [])
    expect(result.recordedScored).toBe(true)
    expect(result.status).toBe('notSatisfied')
  })

  test('current eligibility without recorded scoring is distinct', () => {
    const p1 = player({ technologyIds: ['carrier-ii', 'cruiser-ii'] })
    const result = evaluate('develop-weaponry', [p1], [])
    expect(result.recordedScored).toBe(false)
    expect(result.status).toBe('satisfied')
  })

  test('recorded ids are normalized, so title-case history still matches', () => {
    const p1 = player({ scoredObjectiveIds: ['Diversify Research'] })
    expect(evaluate('diversify-research', [p1], []).recordedScored).toBe(true)
  })

  test('manual scoring works regardless of derivation and can be undone', () => {
    const base = session([player({ tradeGoods: 1, commandTokens: { tactics: 1, strategy: 1 } })], [])
    const revealed = applyMutations(base, [
      { kind: 'REVEAL_OBJECTIVE', objectiveId: 'negotiate-trade-routes', stage: 'stage 1 public' },
      { kind: 'SCORE_OBJECTIVE', playerId: 'p1', objectiveId: 'negotiate-trade-routes' },
    ])

    expect(revealed.revealedObjectives).toEqual([
      { objectiveId: 'negotiate-trade-routes', stage: 'stage 1 public', revealedRound: undefined },
    ])

    const manual = evaluatePublicObjective(revealed, 'p1', 'negotiate-trade-routes', context)
    expect(manual.recordedScored).toBe(true)
    expect(manual.status).toBe('notSatisfied')

    const undone = applyMutation(revealed, {
      kind: 'UNSCORE_OBJECTIVE',
      playerId: 'p1',
      objectiveId: 'negotiate-trade-routes',
    }).session
    expect(evaluatePublicObjective(undone, 'p1', 'negotiate-trade-routes', context).recordedScored).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Purity and determinism
// ---------------------------------------------------------------------------

describe('evaluator purity', () => {
  test('evaluating all objectives twice yields identical results and leaves the session untouched', () => {
    const players = [
      player({
        factionId: 'saar',
        technologyIds: ['carrier-ii', 'floating-factory-ii', 'neural-motivator', 'psychoarchaeology'],
        tradeGoods: 4,
        commandTokens: { tactics: 2, strategy: 2 },
        scoredObjectiveIds: ['develop-weaponry'],
      }),
      player({ factionId: 'jolnar' }, 'p2'),
    ]
    const tiles = board([
      tile(0, 0, [
        planet('lisis-ii', { controllerId: 'p2', attachments: ['demilitarized-zone'] }),
        planet('ragh', { controllerId: 'p1' }),
      ], [unit('dock-home', 'space dock', 'p1')]),
      tile(1, 0, [planet('wellon', { controllerId: 'p1', units: [unit('pds-1', 'pds', 'p1')] })], [unit('cruiser-1', 'cruiser', 'p1')]),
      tile(0, -1, [planet('mecatol-rex')], [unit('destroyer-1', 'destroyer', 'p1')], 'mecatol'),
      tile(2, 0, [], [unit('fighter-1', 'fighter', 'p1')]),
      tile(2, -2, [], [unit('fighter-2', 'fighter', 'p1')]),
      tile(-2, 2, [], [unit('fighter-3', 'fighter', 'p1')]),
    ])
    const game = session(players, tiles)
    const snapshot = structuredClone(game)

    const first = evaluateAllPublicObjectives(game, 'p1', context)
    const second = evaluateAllPublicObjectives(game, 'p1', context)

    expect(first).toEqual(second)
    expect(first).toHaveLength(40)
    expect(new Set(first.map((result) => result.status)).size).toBeGreaterThan(0)
    expect(game).toEqual(snapshot)
  })
})
