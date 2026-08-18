import assert from 'node:assert/strict'
import test from 'node:test'
import { applyMutation } from './mutations'
import { SESSION_SCHEMA_VERSION, localPlayer, tileKey, type GameSession } from './types'
import { createSession, exportSession, importSession, migrateSession, SessionMigrationError } from './schema'
import { SessionRepository, memoryStore, SESSION_KEY_PREFIX, SESSION_INDEX_KEY } from './storage'

function saarSession(): GameSession {
  return createSession({
    name: 'Saar test game',
    players: [
      { id: 'p1', name: 'Local', factionId: 'saar', isLocal: true },
      { id: 'p2', name: 'Rival', factionId: 'jolnar' },
    ],
  })
}

test('a new session is partial: unknown round, phase, map, and technology', () => {
  const session = saarSession()
  assert.equal(session.schemaVersion, SESSION_SCHEMA_VERSION)
  assert.equal(session.round, undefined)
  assert.equal(session.phase, undefined)
  assert.deepEqual(session.map.tiles, {})
  assert.equal(session.players[0].technologyKnowledge, 'partial')
  assert.equal(localPlayer(session)?.id, 'p1')
})

test('the local player is explicit and exclusive', () => {
  const session = applyMutation(saarSession(), { kind: 'SET_LOCAL_PLAYER', playerId: 'p2' }).session
  assert.equal(localPlayer(session)?.id, 'p2')
  assert.equal(session.players.filter((player) => player.isLocal).length, 1)
})

test('space docks can be placed in the space area, which Clan of Saar requires', () => {
  const position = { q: 1, r: -1 }
  let session = saarSession()
  session = applyMutation(session, { kind: 'SET_TILE', position, tileId: '18' }).session
  session = applyMutation(session, {
    kind: 'PLACE_UNITS',
    position,
    unitKey: 'space dock',
    ownerId: 'p1',
    count: 1,
    upgraded: true,
  }).session

  const tile = session.map.tiles[tileKey(position)]
  assert.equal(tile.spaceUnits.length, 1)
  assert.equal(tile.spaceUnits[0].unitKey, 'space dock')
  assert.equal(tile.spaceUnits[0].upgraded, true)
  assert.equal(tile.planets.length, 0, 'a Floating Factory must not require a planet')
})

test('placement records system, unit type, count, owner, and damage', () => {
  const position = { q: 0, r: 0 }
  let session = saarSession()
  session = applyMutation(session, { kind: 'PLACE_UNITS', position, unitKey: 'dreadnought', ownerId: 'p1', count: 2 }).session
  session = applyMutation(session, { kind: 'SET_UNIT_DAMAGE', position, unitKey: 'dreadnought', ownerId: 'p1', damaged: 1 }).session

  const [unit] = session.map.tiles[tileKey(position)].spaceUnits
  assert.equal(unit.count, 2)
  assert.equal(unit.ownerId, 'p1')
  assert.equal(unit.damaged, 1)
})

test('unknown planet control stays unknown rather than becoming uncontrolled', () => {
  const position = { q: 2, r: 0 }
  let session = applyMutation(saarSession(), { kind: 'SET_TILE', position, tileId: '30' }).session
  session = applyMutation(session, { kind: 'ADD_ATTACHMENT', position, planetId: 'Abyz', attachment: 'Mining World' }).session

  const planet = session.map.tiles[tileKey(position)].planets[0]
  assert.equal(planet.controllerId, undefined)
  assert.deepEqual(planet.attachments, ['Mining World'])
})

test('tiles can be added incrementally and unknown positions are distinct from empty', () => {
  let session = saarSession()
  session = applyMutation(session, { kind: 'SET_TILE', position: { q: 0, r: 0 }, tileId: '18' }).session
  session = applyMutation(session, { kind: 'SET_TILE', position: { q: 3, r: -1 }, knowledge: 'unknown' }).session
  session = applyMutation(session, { kind: 'SET_TILE', position: { q: 4, r: -1 }, knowledge: 'empty' }).session

  assert.equal(session.map.tiles['0,0'].knowledge, 'known')
  assert.equal(session.map.tiles['3,-1'].knowledge, 'unknown')
  assert.equal(session.map.tiles['4,-1'].knowledge, 'empty')
})

test('component state actions and counters mutate and reverse', () => {
  let session = saarSession()
  session = applyMutation(session, { kind: 'EXHAUST_COMPONENT', playerId: 'p1', componentId: 'leader:captain-mendosa' }).session
  assert.equal(session.players[0].components[0].readyState, 'exhausted')

  session = applyMutation(session, { kind: 'READY_COMPONENT', playerId: 'p1', componentId: 'leader:captain-mendosa' }).session
  assert.equal(session.players[0].components[0].readyState, 'ready')

  session = applyMutation(session, { kind: 'INCREMENT_COUNTER', playerId: 'p1', componentId: 'ability:scavenge', counter: 'tradeGoods', by: 2 }).session
  session = applyMutation(session, { kind: 'DECREMENT_COUNTER', playerId: 'p1', componentId: 'ability:scavenge', counter: 'tradeGoods' }).session
  const scavenge = session.players[0].components.find((component) => component.componentId === 'ability:scavenge')
  assert.equal(scavenge?.counters?.tradeGoods, 1)
})

test('every mutation appends a timestamped log entry', () => {
  const session = applyMutation(saarSession(), { kind: 'SET_ROUND', round: 3 }).session
  const last = session.log.at(-1)
  assert.equal(last?.kind, 'SET_ROUND')
  assert.match(last?.at ?? '', /^\d{4}-\d{2}-\d{2}T/)
})

test('static definitions are referenced by id, never copied into the session', () => {
  const session = applyMutation(saarSession(), { kind: 'ADD_TECHNOLOGY', playerId: 'p1', technologyId: 'technology:chaos-mapping' }).session
  const serialized = JSON.stringify(session)
  assert.ok(serialized.includes('technology:chaos-mapping'))
  assert.ok(!serialized.includes('asteroid fields'), 'rules text must not be duplicated into saved sessions')
})

test('sessions survive save, reload, and restart via the repository', () => {
  const store = memoryStore()
  const repository = new SessionRepository(store)
  const session = applyMutation(saarSession(), { kind: 'SET_ROUND', round: 2 }).session
  repository.save(session)
  repository.setActiveId(session.id)

  const restored = new SessionRepository(store).loadActive()
  assert.equal(restored.session?.round, 2)
  assert.equal(restored.session?.players[0].factionId, 'saar')
})

test('multiple sessions can be created, listed, and deleted', () => {
  const repository = new SessionRepository(memoryStore())
  const first = createSession({ name: 'Game one' })
  const second = createSession({ name: 'Game two' })
  repository.save(first)
  repository.save(second)
  assert.equal(repository.list().length, 2)

  repository.delete(first.id)
  assert.deepEqual(
    repository.list().map((entry) => entry.name),
    ['Game two'],
  )
})

test('a corrupt payload is quarantined and the most recent valid session is preserved', () => {
  const store = memoryStore()
  const repository = new SessionRepository(store)
  const good = createSession({ name: 'Good game' })
  repository.save(good)

  store.setItem(`${SESSION_KEY_PREFIX}broken`, '{not json')
  store.setItem(SESSION_INDEX_KEY, JSON.stringify([{ id: 'broken', name: 'Broken', updatedAt: '2999-01-01T00:00:00.000Z' }, { id: good.id, name: good.name, updatedAt: good.updatedAt }]))
  repository.setActiveId('broken')

  const result = repository.loadActive()
  assert.ok(result.error)
  assert.equal(result.session?.name, 'Good game')
  assert.equal(store.getItem('ti4lookup:quarantine:broken'), '{not json')
})

test('export and import round-trip produces an independent copy', () => {
  const session = applyMutation(saarSession(), { kind: 'SET_ROUND', round: 4 }).session
  const imported = importSession(exportSession(session))
  assert.notEqual(imported.id, session.id)
  assert.equal(imported.round, 4)
  assert.equal(imported.players[0].factionId, 'saar')
})

test('v1 sessions migrate forward without inventing certainty', () => {
  const legacy = {
    id: 'legacy-1',
    name: 'Legacy game',
    schemaVersion: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    ruleset: { prophecyOfKings: true },
    players: [{ id: 'p1', factionId: 'saar', isLocal: true, technologies: ['technology:chaos-mapping'] }],
    map: { tiles: { '0,0': { position: { q: 0, r: 0 }, tileId: '18', planets: [], spaceUnits: [], tokens: [] }, '1,0': { position: { q: 1, r: 0 }, planets: [], spaceUnits: [], tokens: [] } } },
  }

  const migrated = migrateSession(legacy)
  assert.equal(migrated.schemaVersion, SESSION_SCHEMA_VERSION)
  assert.deepEqual(migrated.players[0].technologyIds, ['technology:chaos-mapping'])
  assert.equal(migrated.players[0].technologyKnowledge, 'partial')
  assert.equal(migrated.map.tiles['0,0'].knowledge, 'known')
  assert.equal(migrated.map.tiles['1,0'].knowledge, 'unknown')
})

test('a future schema version is refused instead of silently downgraded', () => {
  assert.throws(
    () => migrateSession({ id: 'future', schemaVersion: SESSION_SCHEMA_VERSION + 1 }),
    SessionMigrationError,
  )
})
