import { beforeEach, expect, test } from 'vitest'
import { applyMutation } from '../src/lib/session/mutations'
import {
  createSession,
  migrateSession,
  SessionMigrationError,
} from '../src/lib/session/schema'
import {
  ACTIVE_SESSION_KEY,
  browserStore,
  memoryStore,
  SESSION_INDEX_KEY,
  SESSION_KEY_PREFIX,
  SessionRepository,
  type KeyValueStore,
} from '../src/lib/session/storage'
import { sessionStore, type SessionStore } from '../src/lib/session/store.svelte'
import { SESSION_SCHEMA_VERSION, localPlayer } from '../src/lib/session/types'

/**
 * Browser-mode tests for the persistent game-session model (ti4lookup-fktd).
 * These run against real localStorage in headless chromium.
 */

const QUARANTINE_PREFIX = 'ti4lookup:quarantine:'

type StoreCtor = new (store: KeyValueStore) => SessionStore
const FreshStore = sessionStore.constructor as unknown as StoreCtor

function localStorageStore(): KeyValueStore {
  const store = browserStore()
  if (!store) throw new Error('localStorage is unavailable in this environment')
  return store
}

function freshStore(): SessionStore {
  return new FreshStore(localStorageStore())
}

function browserRepository(): SessionRepository {
  return new SessionRepository(localStorageStore())
}

function twoPlayerSession(name = 'Test game') {
  return createSession({
    name,
    players: [
      { id: 'p1', name: 'Local', factionId: 'saar', isLocal: true },
      { id: 'p2', name: 'Rival', factionId: 'jolnar' },
    ],
  })
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child)
  }
  return value
}

beforeEach(() => {
  localStorage.clear()
})

// --- Partial-by-design state -------------------------------------------------

test('a fresh session leaves every unknown fact undefined rather than zero, none, or false', () => {
  const session = twoPlayerSession('Partial game')

  expect(session.schemaVersion).toBe(SESSION_SCHEMA_VERSION)
  expect(session.round).toBeUndefined()
  expect(session.phase).toBeUndefined()
  expect(session.activePlayerId).toBeUndefined()
  expect(session.map.tiles).toEqual({})
  expect(localPlayer(session)?.id).toBe('p1')

  const rival = session.players[1]
  expect(rival.victoryPoints).toBeUndefined()
  expect(rival.commandTokens).toBeUndefined()
  expect(rival.tradeGoods).toBeUndefined()
  expect(rival.commodities).toBeUndefined()
  expect(rival.strategyCardIds).toBeUndefined()

  const round = applyMutation(session, { kind: 'SET_ROUND', round: 3 }).session
  expect(round.round).toBe(3)
  expect(round.players[1].victoryPoints).toBeUndefined()
})

test('tile knowledge is a tri-state and a never-explored coordinate stays distinct from an unknown tile', () => {
  let session = twoPlayerSession()
  session = applyMutation(session, { kind: 'SET_TILE', position: { q: 0, r: 0 }, tileId: '18' }).session
  session = applyMutation(session, { kind: 'SET_TILE', position: { q: 3, r: -1 }, knowledge: 'unknown' }).session
  session = applyMutation(session, { kind: 'SET_TILE', position: { q: 4, r: -1 }, knowledge: 'empty' }).session

  expect(session.map.tiles['0,0']).toMatchObject({ tileId: '18', knowledge: 'known' })
  expect(session.map.tiles['3,-1']).toMatchObject({ tileId: undefined, knowledge: 'unknown' })
  expect(session.map.tiles['4,-1']).toMatchObject({ tileId: undefined, knowledge: 'empty' })
  expect(session.map.tiles['3,-1'].knowledge).not.toBe(session.map.tiles['4,-1'].knowledge)
  expect(session.map.tiles['9,9']).toBeUndefined()
})

test('player technology distinguishes partial observation from an exhaustive list', () => {
  let session = twoPlayerSession()
  expect(session.players[0].technologyKnowledge).toBe('partial')

  session = applyMutation(session, { kind: 'ADD_TECHNOLOGY', playerId: 'p1', technologyId: 'gravity-drive' }).session
  session = applyMutation(session, { kind: 'ADD_TECHNOLOGY', playerId: 'p1', technologyId: 'chaos-mapping' }).session
  expect(session.players[0].technologyIds).toEqual(['gravity-drive', 'chaos-mapping'])
  expect(session.players[0].technologyKnowledge).toBe('partial')

  session = applyMutation(session, { kind: 'SET_TECHNOLOGY_KNOWLEDGE', playerId: 'p1', knowledge: 'complete' }).session
  expect(session.players[0].technologyKnowledge).toBe('complete')

  session = applyMutation(session, { kind: 'SET_TECHNOLOGY_KNOWLEDGE', playerId: 'p1', knowledge: 'partial' }).session
  expect(session.players[0].technologyKnowledge).toBe('partial')
})

test('planet control remains unknown until observed, including after being cleared', () => {
  const position = { q: 2, r: 0 }
  let session = twoPlayerSession()
  session = applyMutation(session, { kind: 'SET_TILE', position, tileId: '30' }).session
  session = applyMutation(session, { kind: 'ADD_ATTACHMENT', position, planetId: 'Abyz', attachment: 'mining-world' }).session

  const planet = () => session.map.tiles['2,0'].planets.find((entry) => entry.planetId === 'Abyz')!
  expect(planet().controllerId).toBeUndefined()
  expect(planet().attachments).toEqual(['mining-world'])

  session = applyMutation(session, { kind: 'SET_PLANET_CONTROL', position, planetId: 'Abyz', controllerId: 'p2' }).session
  expect(planet().controllerId).toBe('p2')

  session = applyMutation(session, { kind: 'SET_PLANET_CONTROL', position, planetId: 'Abyz', controllerId: undefined }).session
  expect(planet().controllerId).toBeUndefined()
})

// --- Incremental entry -------------------------------------------------------

test('roster, map, technologies, and plastic accumulate incrementally without clobbering earlier facts', () => {
  let session = twoPlayerSession('Incremental game')

  expect(session.players.map((player) => player.factionId)).toEqual(['saar', 'jolnar'])
  expect(Object.keys(session.map.tiles)).toEqual([])

  session = applyMutation(session, { kind: 'SET_TILE', position: { q: 0, r: 0 }, tileId: '18' }).session
  expect(Object.keys(session.map.tiles)).toEqual(['0,0'])
  expect(session.players[0].technologyIds).toEqual([])

  session = applyMutation(session, { kind: 'ADD_TECHNOLOGY', playerId: 'p1', technologyId: 'gravity-drive' }).session
  expect(session.players[0].technologyIds).toEqual(['gravity-drive'])
  expect(session.map.tiles['0,0']).toBeDefined()

  session = applyMutation(session, { kind: 'PLACE_UNITS', position: { q: 0, r: 0 }, planetId: 'Abyz', unitKey: 'infantry', ownerId: 'p1', count: 3 }).session
  session = applyMutation(session, { kind: 'PLACE_UNITS', position: { q: 0, r: 0 }, unitKey: 'carrier', ownerId: 'p1', count: 1 }).session
  session = applyMutation(session, { kind: 'SET_UNIT_DAMAGE', position: { q: 0, r: 0 }, unitKey: 'carrier', ownerId: 'p1', damaged: 1 }).session

  const tile = session.map.tiles['0,0']
  expect(tile.planets[0].units[0]).toMatchObject({ unitKey: 'infantry', count: 3, ownerId: 'p1' })
  expect(tile.spaceUnits[0]).toMatchObject({ unitKey: 'carrier', count: 1, ownerId: 'p1', damaged: 1 })
  expect(session.players[0].technologyIds).toEqual(['gravity-drive'])
})

test('placements record system/planet location, unit type, count, owner, damage, and support removal', () => {
  const position = { q: -2, r: 2 }
  let session = twoPlayerSession()

  session = applyMutation(session, { kind: 'PLACE_UNITS', position, unitKey: 'dreadnought', ownerId: 'p1', count: 1 }).session
  session = applyMutation(session, { kind: 'PLACE_UNITS', position, unitKey: 'dreadnought', ownerId: 'p1', count: 1 }).session
  session = applyMutation(session, { kind: 'SET_UNIT_DAMAGE', position, unitKey: 'dreadnought', ownerId: 'p1', damaged: 1 }).session

  const space = session.map.tiles['-2,2'].spaceUnits
  expect(space).toHaveLength(1)
  expect(space[0]).toMatchObject({ unitKey: 'dreadnought', count: 2, ownerId: 'p1', damaged: 1 })

  session = applyMutation(session, { kind: 'PLACE_UNITS', position, planetId: 'Mecatol Rex', unitKey: 'infantry', ownerId: 'p2', count: 5 }).session
  const mecatol = session.map.tiles['-2,2'].planets.find((planet) => planet.planetId === 'Mecatol Rex')!
  expect(mecatol.units[0]).toMatchObject({ unitKey: 'infantry', count: 5, ownerId: 'p2' })

  session = applyMutation(session, { kind: 'REMOVE_UNITS', position, unitKey: 'dreadnought', ownerId: 'p1', count: 2 }).session
  expect(session.map.tiles['-2,2'].spaceUnits).toEqual([])
  expect(session.map.tiles['-2,2'].planets[0].units).toHaveLength(1)
})

test('structures can occupy the space area, which the Saar Floating Factory requires', () => {
  const position = { q: 1, r: -1 }
  let session = twoPlayerSession()
  session = applyMutation(session, { kind: 'SET_TILE', position, tileId: '18' }).session
  session = applyMutation(session, { kind: 'PLACE_UNITS', position, unitKey: 'space dock', ownerId: 'p1', count: 1, upgraded: true }).session

  const tile = session.map.tiles['1,-1']
  expect(tile.spaceUnits).toHaveLength(1)
  expect(tile.spaceUnits[0]).toMatchObject({ unitKey: 'space dock', ownerId: 'p1', count: 1, upgraded: true })
  expect(tile.planets).toEqual([])
})

// --- Persistence across restart ---------------------------------------------

test('mutations autosave to real localStorage without an explicit save workflow', () => {
  const store = freshStore()
  store.init()
  const session = store.create({ name: 'Autosave game', players: [{ id: 'p1', factionId: 'saar', isLocal: true }] })
  store.mutate({ kind: 'SET_ROUND', round: 2 })

  expect(store.status).toBe('saved')
  const raw = localStorage.getItem(`${SESSION_KEY_PREFIX}${session.id}`)
  expect(raw).not.toBeNull()
  expect(JSON.parse(raw!).round).toBe(2)
  expect(localStorage.getItem(ACTIVE_SESSION_KEY)).toBe(session.id)
})

test('a restarted application restores the active session from real localStorage into a fresh store', () => {
  const store = freshStore()
  store.init()
  store.create({ name: 'Restart game', players: [{ id: 'p1', factionId: 'saar', isLocal: true }] })
  store.mutate({ kind: 'SET_ROUND', round: 5 })
  store.mutate({ kind: 'SET_PHASE', phase: 'action' })
  store.mutate({ kind: 'SET_TILE', position: { q: 0, r: 0 }, tileId: '18' })
  store.mutate({ kind: 'PLACE_UNITS', position: { q: 0, r: 0 }, unitKey: 'carrier', ownerId: 'p1', count: 2 })

  const revived = freshStore()
  expect(revived.ready).toBe(false)
  revived.init()
  expect(revived.ready).toBe(true)
  expect(revived.loadError).toBeUndefined()
  expect(revived.session?.name).toBe('Restart game')
  expect(revived.session?.round).toBe(5)
  expect(revived.session?.phase).toBe('action')
  expect(revived.session?.map.tiles['0,0']).toMatchObject({ tileId: '18', knowledge: 'known' })
  expect(revived.session?.map.tiles['0,0'].spaceUnits[0]).toMatchObject({ unitKey: 'carrier', count: 2 })
  expect(localPlayer(revived.session!)?.factionId).toBe('saar')
})

// --- Torn-write recovery -----------------------------------------------------

test('the session index rebuilds itself from session keys after a torn or missing index write', () => {
  const repository = browserRepository()
  const first = createSession({ id: 'game-a', name: 'Game A' })
  const second = createSession({ id: 'game-b', name: 'Game B' })
  repository.save(first)
  repository.save(second)

  localStorage.setItem(SESSION_INDEX_KEY, '{torn-write')
  let entries = repository.list()
  expect(entries.map((entry) => entry.id).sort()).toEqual(['game-a', 'game-b'])
  expect(() => JSON.parse(localStorage.getItem(SESSION_INDEX_KEY)!)).not.toThrow()

  localStorage.removeItem(SESSION_INDEX_KEY)
  entries = repository.list()
  expect(entries.map((entry) => entry.id).sort()).toEqual(['game-a', 'game-b'])
})

test('an unreadable payload is quarantined, not deleted, so the last valid session survives', () => {
  const repository = browserRepository()
  const good = applyMutation(createSession({ id: 'good-game', name: 'Last valid game' }), { kind: 'SET_ROUND', round: 7 }).session
  repository.save(good)

  const tornPayload = '{"id":"broken","name":"Interrupted sav'
  localStorage.setItem(`${SESSION_KEY_PREFIX}broken`, tornPayload)
  localStorage.setItem(
    SESSION_INDEX_KEY,
    JSON.stringify([
      { id: 'broken', name: 'Broken', updatedAt: '2999-01-01T00:00:00.000Z' },
      { id: good.id, name: good.name, updatedAt: good.updatedAt },
    ]),
  )
  localStorage.setItem(ACTIVE_SESSION_KEY, 'broken')

  const result = repository.loadActive()
  expect(result.error).toBeTruthy()
  expect(result.session?.id).toBe(good.id)
  expect(result.session?.round).toBe(7)

  expect(localStorage.getItem(`${QUARANTINE_PREFIX}broken`)).toBe(tornPayload)
  expect(localStorage.getItem(`${SESSION_KEY_PREFIX}broken`)).toBe(tornPayload)
  expect(repository.load(good.id).error).toBeUndefined()
})

// --- Multiple named sessions -------------------------------------------------

test('multiple named sessions can be created, resumed, and deleted', () => {
  const store = freshStore()
  store.init()
  const friday = store.create({ name: 'Friday night', players: [{ id: 'p1', factionId: 'saar', isLocal: true }] })
  const sunday = store.create({ name: 'Sunday matinee', players: [{ id: 'p2', factionId: 'jolnar', isLocal: true }] })

  expect(store.sessions).toHaveLength(2)
  expect(store.sessions.map((entry) => entry.name).sort()).toEqual(['Friday night', 'Sunday matinee'])

  store.open(friday.id)
  expect(store.session?.name).toBe('Friday night')
  store.mutate({ kind: 'SET_ROUND', round: 4 })
  store.open(sunday.id)
  expect(store.session?.round).toBeUndefined()

  store.remove(sunday.id)
  expect(store.sessions).toHaveLength(1)
  expect(store.session?.id).toBe(friday.id)
  expect(store.session?.round).toBe(4)

  store.remove(friday.id)
  expect(store.sessions).toHaveLength(0)
  expect(store.session).toBeUndefined()
})

test('export produces portable JSON and import round-trips into an independent session', () => {
  const store = freshStore()
  store.init()
  const original = store.create({ name: 'Export game', players: [{ id: 'p1', factionId: 'saar', isLocal: true }] })
  store.mutate({ kind: 'SET_ROUND', round: 3 })
  store.mutate({ kind: 'PLACE_UNITS', position: { q: 2, r: 0 }, unitKey: 'dreadnought', ownerId: 'p1', count: 1 })

  const payload = store.exportActive()!
  const envelope = JSON.parse(payload)
  expect(envelope.format).toBe('ti4lookup.session')
  expect(envelope.version).toBe(SESSION_SCHEMA_VERSION)
  expect(envelope.session.id).toBe(original.id)
  expect(envelope.session.round).toBe(3)

  store.import(payload)
  const imported = store.session!
  expect(imported.id).not.toBe(original.id)
  expect(imported.name).toBe('Export game (imported)')
  expect(imported.round).toBe(3)
  expect(imported.map.tiles['2,0'].spaceUnits[0]).toMatchObject({ unitKey: 'dreadnought', count: 1, ownerId: 'p1' })
  expect(store.sessions.some((entry) => entry.id === imported.id)).toBe(true)

  // Editing the imported copy leaves both the backup payload and the original record untouched.
  store.mutate({ kind: 'SET_ROUND', round: 9 })
  expect(store.session?.round).toBe(9)
  expect(JSON.parse(localStorage.getItem(`${SESSION_KEY_PREFIX}${original.id}`)!).round).toBe(3)
  expect(JSON.parse(payload).session.round).toBe(3)
})

// --- Versioned migration -----------------------------------------------------

test('a representative v1 session migrates forward without inventing certainty', () => {
  const legacy = {
    id: 'legacy-1',
    name: 'Legacy game',
    schemaVersion: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    ruleset: { prophecyOfKings: true },
    players: [
      { id: 'p1', factionId: 'saar', isLocal: true, technologies: ['gravity-drive'] },
      { id: 'p2', factionId: 'jolnar' },
    ],
    map: {
      tiles: {
        '0,0': {
          position: { q: 0, r: 0 },
          tileId: '18',
          rotation: 3,
          planets: [{ planetId: 'Abyz', attachments: ['mining-world'] }],
          spaceUnits: [{ unitId: 'dreadnought', count: 2, ownerId: 'p1' }],
          tokens: [],
        },
        '1,0': { position: { q: 1, r: 0 }, planets: [], spaceUnits: [], tokens: [] },
      },
    },
  }

  const migrated = migrateSession(legacy)
  expect(migrated.schemaVersion).toBe(SESSION_SCHEMA_VERSION)
  expect(migrated.players[0].technologyIds).toEqual(['gravity-drive'])
  expect(migrated.players[0].technologyKnowledge).toBe('partial')
  expect(migrated.players[1].technologyKnowledge).toBe('partial')
  expect(migrated.round).toBeUndefined()

  const home = migrated.map.tiles['0,0']
  expect(home.knowledge).toBe('known')
  expect(home.rotation).toBe(3)
  expect(home.spaceUnits[0]).toMatchObject({ unitKey: 'dreadnought', count: 2, ownerId: 'p1' })
  expect(home.planets[0]).toMatchObject({ planetId: 'Abyz', attachments: ['mining-world'], controllerId: undefined })
  expect(migrated.map.tiles['1,0'].knowledge).toBe('unknown')

  const repository = new SessionRepository(memoryStore())
  repository.save(migrated)
  expect(repository.load('legacy-1').session?.schemaVersion).toBe(SESSION_SCHEMA_VERSION)
})

test('a failed migration quarantines the payload and preserves the most recent valid session', () => {
  expect(() => migrateSession({ id: 'future', schemaVersion: SESSION_SCHEMA_VERSION + 5 })).toThrow(SessionMigrationError)

  const repository = browserRepository()
  const good = applyMutation(createSession({ id: 'still-here', name: 'Still here' }), { kind: 'SET_ROUND', round: 7 }).session
  repository.save(good)

  const futurePayload = JSON.stringify({ id: 'from-future', name: 'From the future', schemaVersion: SESSION_SCHEMA_VERSION + 5 })
  localStorage.setItem(`${SESSION_KEY_PREFIX}from-future`, futurePayload)
  localStorage.setItem(
    SESSION_INDEX_KEY,
    JSON.stringify([
      { id: 'from-future', name: 'From the future', updatedAt: '2999-01-01T00:00:00.000Z' },
      { id: good.id, name: good.name, updatedAt: good.updatedAt },
    ]),
  )
  localStorage.setItem(ACTIVE_SESSION_KEY, 'from-future')

  const result = repository.loadActive()
  expect(result.error).toMatch(/newer than supported/)
  expect(result.session?.id).toBe(good.id)
  expect(result.session?.round).toBe(7)
  expect(localStorage.getItem(`${QUARANTINE_PREFIX}from-future`)).toBe(futurePayload)
  expect(repository.load(good.id).session?.schemaVersion).toBe(SESSION_SCHEMA_VERSION)
})

// --- Immutable mutations, event log, undo ------------------------------------

test('mutations apply immutably and append timestamped event-log entries', () => {
  const base = deepFreeze(twoPlayerSession('Immutable game'))
  const snapshot = JSON.stringify(base)

  const { session, summary } = applyMutation(base, {
    kind: 'PLACE_UNITS',
    position: { q: 0, r: 0 },
    unitKey: 'fighter',
    ownerId: 'p1',
    count: 2,
  })

  expect(session).not.toBe(base)
  expect(JSON.stringify(base)).toBe(snapshot)
  expect(base.log).toHaveLength(0)
  expect(session.log).toHaveLength(1)
  expect(session.log[0].kind).toBe('PLACE_UNITS')
  expect(session.log[0].at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)
  expect(session.log[0].id).toBeTruthy()
  expect(summary).toContain('fighter')
  expect(session.map.tiles['0,0'].spaceUnits[0]).toMatchObject({ unitKey: 'fighter', count: 2 })

  const again = applyMutation(session, { kind: 'SET_ROUND', round: 2 }).session
  expect(session.log).toHaveLength(1)
  expect(again.log).toHaveLength(2)
  expect(again.log.every((entry) => entry.kind.length > 0 && entry.summary.length > 0)).toBe(true)
})

test('undo reverts one step and the snapshot stack is bounded', () => {
  const store = freshStore()
  store.init()
  store.create({ name: 'Undo game', players: [{ id: 'p1', factionId: 'saar', isLocal: true }] })
  expect(store.canUndo).toBe(false)

  store.mutate({ kind: 'SET_ROUND', round: 1 })
  expect(store.canUndo).toBe(true)
  store.undo()
  expect(store.session?.round).toBeUndefined()
  expect(store.canUndo).toBe(false)
  store.undo()
  expect(store.session?.round).toBeUndefined()

  for (let round = 1; round <= 50; round++) store.mutate({ kind: 'SET_ROUND', round })
  expect(store.session?.round).toBe(50)

  store.undo()
  expect(store.session?.round).toBe(49)

  let remaining = 1
  while (store.canUndo) {
    store.undo()
    remaining++
  }
  expect(remaining).toBeLessThan(50)
  expect(store.session?.round).toBe(50 - remaining)
  store.undo()
  expect(store.session?.round).toBe(50 - remaining)
})

// --- Catalog references ------------------------------------------------------

test('sessions reference catalog ids only and never duplicate static definitions', () => {
  const position = { q: 0, r: 0 }
  let session = twoPlayerSession('Lean game')
  session = applyMutation(session, { kind: 'ADD_TECHNOLOGY', playerId: 'p1', technologyId: 'gravity-drive' }).session
  session = applyMutation(session, { kind: 'SET_TILE', position, tileId: '18' }).session
  session = applyMutation(session, { kind: 'REVEAL_OBJECTIVE', objectiveId: 'diversify-interests', stage: 'I' }).session
  session = applyMutation(session, { kind: 'PLACE_UNITS', position, planetId: 'Abyz', unitKey: 'infantry', ownerId: 'p1', count: 4 }).session

  const serialized = JSON.stringify(session)
  for (const id of ['gravity-drive', 'saar', '"18"', 'diversify-interests', 'infantry', 'Abyz']) {
    expect(serialized).toContain(id)
  }

  expect(serialized).not.toContain('rulesText')
  expect(serialized).not.toContain('apply +1 to the move value')
  expect(serialized).not.toContain('prerequisites')

  const repository = browserRepository()
  repository.save(session)
  const stored = localStorage.getItem(`${SESSION_KEY_PREFIX}${session.id}`)!
  expect(stored).not.toContain('rulesText')
  expect(stored).not.toContain('apply +1 to the move value')
})
