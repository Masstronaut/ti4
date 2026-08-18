import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { GameSession, HexTile, PlayerState, UnitPlacement } from '../session/types'
import { tileKey } from '../session/types'
import { publicObjectives } from './objectiveData'
import { canScoreObjectivesIgnoringHomeControl, evaluatePublicObjective, homePlanetsControlledForScoring, spaceDockCount } from './objectives'
import type { ObjectiveEvaluationContext } from './objectives'

const boardPositions = [
  { q: 0, r: 0 },
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
]

const planetCatalog: ObjectiveEvaluationContext['planetCatalog'] = [
  { id: 'mecatol-rex', trait: 'cultural', resources: 1, influence: 6, mecatol: true },
  { id: 'lisis-ii', trait: 'industrial', resources: 1, influence: 0 },
  { id: 'ragh', trait: 'hazardous', resources: 2, influence: 1 },
  { id: 'jord', trait: 'industrial', resources: 4, influence: 2 },
  { id: 'wellon', trait: 'industrial', resources: 1, influence: 2, technologySpecialty: 'yellow' },
  { id: 'bereg', trait: 'hazardous', resources: 3, influence: 1 },
  { id: 'lirta-iv', trait: 'hazardous', resources: 2, influence: 3 },
  { id: 'primor', trait: 'cultural', resources: 2, influence: 1, legendary: true },
  { id: 'arnor', trait: 'industrial', resources: 2, influence: 1 },
  { id: 'lor', trait: 'industrial', resources: 1, influence: 2 },
]

const context: ObjectiveEvaluationContext = {
  boardPositions,
  planetCatalog,
  tileCatalog: [
    { tileId: 'mecatol', mecatol: true },
    { tileId: 'asteroid-field', anomaly: 'asteroid' },
  ],
}

function csvRows(csv: string): string[][] {
  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let quoted = false
  for (let index = 0; index < csv.length; index += 1) {
    const char = csv[index]
    const next = csv[index + 1]
    if (char === '"' && quoted && next === '"') {
      field += '"'
      index += 1
    } else if (char === '"') {
      quoted = !quoted
    } else if (char === ',' && !quoted) {
      row.push(field)
      field = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') index += 1
      row.push(field)
      if (row.some((value) => value.length > 0)) rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

function unit(id: string, unitKey: string, ownerId: string, count = 1): UnitPlacement {
  return { id, unitKey, ownerId, count }
}

function tile(q: number, r: number, planets: HexTile['planets'] = [], spaceUnits: UnitPlacement[] = [], tileId?: string): HexTile {
  return {
    position: { q, r },
    tileId,
    knowledge: 'known',
    planets,
    spaceUnits,
    tokens: [],
  }
}

function player(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    id: 'p1',
    isLocal: true,
    factionId: 'sol',
    technologyIds: [],
    technologyKnowledge: 'complete',
    components: [],
    scoredObjectiveIds: [],
    ...overrides,
  }
}

function session(players: PlayerState[], tiles: HexTile[]): GameSession {
  return {
    id: 's',
    name: 'test',
    schemaVersion: 2,
    createdAt: '2026-08-18T00:00:00.000Z',
    updatedAt: '2026-08-18T00:00:00.000Z',
    ruleset: { prophecyOfKings: true, thundersEdge: false, twilightsFall: false, codices: [] },
    players,
    map: { tiles: Object.fromEntries(tiles.map((entry) => [tileKey(entry.position), entry])) },
    decks: { exploration: [] },
    revealedObjectives: [],
    globalComponents: [],
    log: [],
  }
}

test('every public objective definition validates against objectives.csv', () => {
  const csv = readFileSync('public/objectives.csv', 'utf8')
  const rows = csvRows(csv)
  const header = rows[0]
  const publicRows = rows.slice(1).filter((row) => row[header.indexOf('type')] === 'stage 1 public' || row[header.indexOf('type')] === 'stage 2 public')

  assert.equal(publicObjectives.length, 40)
  assert.equal(publicRows.length, 40)

  const byName = new Map(publicObjectives.map((objective) => [objective.name, objective]))
  for (const row of publicRows) {
    const name = row[header.indexOf('name')]
    const definition = byName.get(name)
    assert.ok(definition, `Missing definition for ${name}`)
    assert.equal(definition.points, Number(row[header.indexOf('points')]))
    assert.equal(definition.stage, row[header.indexOf('type')])
    assert.equal(definition.condition, row[header.indexOf('condition')])
  }
})

test('technology color objectives list exact evidence and remaining counts', () => {
  const p1 = player({ technologyIds: ['gravity-drive', 'fleet-logistics', 'neural-motivator'], technologyKnowledge: 'complete' })
  const result = evaluatePublicObjective(session([p1], []), 'p1', 'Diversify Research', context)

  assert.equal(result.status, 'notSatisfied')
  assert.deepEqual(result.evidence.map((entry) => entry.label), ['Gravity Drive', 'Fleet Logistics'])
  assert.deepEqual(result.remaining, ['1 more technology color set with 2'])
})

test('partial technology knowledge makes unmet technology objectives unknown', () => {
  const p1 = player({ technologyIds: ['gravity-drive'], technologyKnowledge: 'partial' })
  const result = evaluatePublicObjective(session([p1], []), 'p1', 'Diversify Research', context)

  assert.equal(result.status, 'unknown')
  assert.deepEqual(result.missingFacts, ['Technology list is partial'])
})

test('Develop Weaponry uses unit-upgrade classification', () => {
  const p1 = player({ technologyIds: ['carrier-ii', 'floating-factory-ii'], technologyKnowledge: 'complete', factionId: 'saar' })
  const result = evaluatePublicObjective(session([p1], []), 'p1', 'Develop Weaponry', context)

  assert.equal(result.status, 'satisfied')
  assert.deepEqual(result.evidence.map((entry) => entry.label), ['Carrier II', 'Floating Factory II'])
})

test('Discover Lost Outposts counts controlled planets with attachments', () => {
  const p1 = player()
  const result = evaluatePublicObjective(session([p1], [
    tile(0, 0, [{ planetId: 'wellon', controllerId: 'p1', attachments: ['demilitarized-zone'], units: [] }]),
    tile(1, 0, [{ planetId: 'bereg', controllerId: 'p1', attachments: ['dyson-sphere'], units: [] }]),
  ]), 'p1', 'Discover Lost Outposts', context)

  assert.equal(result.status, 'satisfied')
  assert.deepEqual(result.evidence.map((entry) => entry.id), ['wellon', 'bereg'])
})

test('Improve Infrastructure requires structures on planets outside home systems', () => {
  const p1 = player({ factionId: 'saar' })
  const result = evaluatePublicObjective(session([p1], [
    tile(0, 0, [{ planetId: 'lisis-ii', controllerId: 'p1', attachments: [], units: [unit('home-pds', 'pds', 'p1')] }]),
    tile(1, 0, [{ planetId: 'wellon', controllerId: 'p1', attachments: [], units: [unit('pds-1', 'pds', 'p1')] }], [unit('floating-1', 'space dock', 'p1')]),
    tile(1, -1, [{ planetId: 'bereg', controllerId: 'p1', attachments: [], units: [unit('dock-1', 'space dock', 'p1')] }]),
    tile(0, -1, [{ planetId: 'primor', controllerId: 'p1', attachments: [], units: [unit('pds-2', 'pds', 'p1')] }]),
  ]), 'p1', 'Improve Infrastructure', context)

  assert.equal(result.status, 'satisfied')
  assert.equal(result.evidence.length, 3)
  assert.ok(result.missingFacts.includes('Space-area structures are recorded but this objective requires structures on planets'))
})

test('geographic adjacency objective uses real hex distance around Mecatol Rex', () => {
  const p1 = player()
  const result = evaluatePublicObjective(session([p1], [
    tile(0, 0, [{ planetId: 'mecatol-rex', attachments: [], units: [] }], [], 'mecatol'),
    tile(1, 0, [], [unit('cruiser-1', 'cruiser', 'p1')]),
    tile(0, -1, [], [unit('destroyer-1', 'destroyer', 'p1')]),
    tile(3, -3, [], [unit('carrier-1', 'carrier', 'p1')]),
  ]), 'p1', 'Intimidate Council', context)

  assert.equal(result.status, 'satisfied')
  assert.deepEqual(result.highlightSystemKeys.sort(), ['0,-1', '1,0'])
})

test('unrecorded required ownership returns unknown instead of absent', () => {
  const p1 = player()
  const result = evaluatePublicObjective(session([p1], [
    tile(0, 0, [{ planetId: 'wellon', attachments: ['attachment'], units: [] }]),
  ]), 'p1', 'Discover Lost Outposts', context)

  assert.equal(result.status, 'unknown')
  assert.ok(result.missingFacts.some((fact) => fact.includes('unknown controller')))
})

test('recorded scoring is distinct from current inferred eligibility', () => {
  const p1 = player({ scoredObjectiveIds: ['Develop Weaponry'], technologyIds: [], technologyKnowledge: 'complete' })
  const result = evaluatePublicObjective(session([p1], []), 'p1', 'Develop Weaponry', context)

  assert.equal(result.recordedScored, true)
  assert.equal(result.status, 'notSatisfied')
})

test('Saar space-area docks count as structures and for Rowl Sarrig style dock queries', () => {
  const p1 = player({ factionId: 'saar' })
  const game = session([p1], [
    tile(0, 0, [], [unit('ff-1', 'space dock', 'p1')]),
    tile(1, 0, [], [unit('ff-2', 'space dock', 'p1')]),
    tile(0, 1, [], [unit('ff-3', 'space dock', 'p1')]),
    tile(1, -1, [{ planetId: 'wellon', attachments: [], units: [unit('pds-1', 'pds', 'p1')] }]),
  ])

  const buildDefenses = evaluatePublicObjective(game, 'p1', 'Build Defenses', context)
  assert.equal(buildDefenses.status, 'satisfied')
  assert.equal(spaceDockCount(game, 'p1').value, 3)
})

test('Saar Nomadic prevents home-control gating through faction ability data', () => {
  const p1 = player({ factionId: 'saar', technologyIds: ['carrier-ii', 'floating-factory-ii'], scoredObjectiveIds: [] })
  const game = session([p1], [
    tile(0, 0, [
      { planetId: 'lisis-ii', controllerId: 'p2', attachments: [], units: [] },
      { planetId: 'ragh', controllerId: 'p2', attachments: [], units: [] },
    ]),
  ])

  assert.equal(canScoreObjectivesIgnoringHomeControl(p1), true)
  assert.equal(homePlanetsControlledForScoring(game, p1), 'satisfied')
  assert.equal(evaluatePublicObjective(game, 'p1', 'Develop Weaponry', context).status, 'satisfied')
})
