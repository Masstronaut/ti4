import { generateId } from './schema'
import {
  localPlayer,
  tileKey,
  type ComponentInstance,
  type GameSession,
  type HexCoord,
  type HexTile,
  type MapToken,
  type PhaseId,
  type PlanetState,
  type PlayerState,
  type Ruleset,
  type UnitPlacement,
} from './types'

/**
 * Every state change flows through one mutation vocabulary so that autosave,
 * the event log, and undo stay consistent across features.
 */
export type SessionMutation =
  | { kind: 'RENAME_SESSION'; name: string }
  | { kind: 'SET_RULESET'; ruleset: Partial<Ruleset> }
  | { kind: 'SET_ROUND'; round: number | undefined }
  | { kind: 'SET_PHASE'; phase: PhaseId | undefined }
  | { kind: 'SET_ACTIVE_PLAYER'; playerId: string | undefined }
  | { kind: 'ADD_PLAYER'; player: Partial<PlayerState> }
  | { kind: 'UPDATE_PLAYER'; playerId: string; patch: Partial<PlayerState> }
  | { kind: 'REMOVE_PLAYER'; playerId: string }
  | { kind: 'SET_LOCAL_PLAYER'; playerId: string }
  | { kind: 'ADD_TECHNOLOGY'; playerId: string; technologyId: string }
  | { kind: 'REMOVE_TECHNOLOGY'; playerId: string; technologyId: string }
  | { kind: 'SET_TECHNOLOGY_KNOWLEDGE'; playerId: string; knowledge: PlayerState['technologyKnowledge'] }
  | { kind: 'ADD_COMPONENT'; playerId?: string; component: ComponentInstance }
  | { kind: 'REMOVE_COMPONENT'; playerId?: string; componentId: string }
  | { kind: 'READY_COMPONENT'; playerId?: string; componentId: string }
  | { kind: 'EXHAUST_COMPONENT'; playerId?: string; componentId: string }
  | { kind: 'LOCK_COMPONENT'; playerId?: string; componentId: string }
  | { kind: 'UNLOCK_COMPONENT'; playerId?: string; componentId: string }
  | { kind: 'PURGE_COMPONENT'; playerId?: string; componentId: string }
  | { kind: 'MARK_USED'; playerId?: string; componentId: string; scope: 'usedThisTurn' | 'usedThisRound' | 'usedThisGame' }
  | { kind: 'CLEAR_USED'; playerId?: string; componentId: string }
  | { kind: 'INCREMENT_COUNTER'; playerId?: string; componentId: string; counter: string; by?: number }
  | { kind: 'DECREMENT_COUNTER'; playerId?: string; componentId: string; counter: string; by?: number }
  | { kind: 'SET_TILE'; position: HexCoord; tileId?: string; rotation?: number; knowledge?: HexTile['knowledge'] }
  | { kind: 'REMOVE_TILE'; position: HexCoord }
  | { kind: 'ADD_TOKEN'; position: HexCoord; token: MapToken }
  | { kind: 'REMOVE_TOKEN'; position: HexCoord; kind_: MapToken['kind'] }
  | { kind: 'SET_PLANET_CONTROL'; position: HexCoord; planetId: string; controllerId: string | undefined }
  | { kind: 'ADD_ATTACHMENT'; position: HexCoord; planetId: string; attachment: string }
  | { kind: 'REMOVE_ATTACHMENT'; position: HexCoord; planetId: string; attachment: string }
  | { kind: 'SET_SLEEPER'; position: HexCoord; planetId: string; present: boolean | undefined }
  | {
      kind: 'PLACE_UNITS'
      position: HexCoord
      /** Omit for the system's space area — where Saar space docks live. */
      planetId?: string
      unitKey: string
      ownerId?: string
      count: number
      upgraded?: boolean
    }
  | { kind: 'REMOVE_UNITS'; position: HexCoord; planetId?: string; unitKey: string; ownerId?: string; count: number }
  | { kind: 'SET_UNIT_DAMAGE'; position: HexCoord; planetId?: string; unitKey: string; ownerId?: string; damaged: number }
  | { kind: 'REVEAL_OBJECTIVE'; objectiveId: string; stage?: string }
  | { kind: 'HIDE_OBJECTIVE'; objectiveId: string }
  | { kind: 'SCORE_OBJECTIVE'; playerId: string; objectiveId: string }
  | { kind: 'UNSCORE_OBJECTIVE'; playerId: string; objectiveId: string }
  | { kind: 'SET_DECK_REMAINING'; trait: string; remaining: Record<string, number> | undefined }

export interface MutationResult {
  session: GameSession
  summary: string
}

const LOG_LIMIT = 200

function clone<T>(value: T): T {
  if (typeof structuredClone !== 'function') return JSON.parse(JSON.stringify(value)) as T
  try {
    return structuredClone(value)
  } catch {
    // Reactive proxies (e.g. a Svelte $state session) are not structurally clonable.
    return JSON.parse(JSON.stringify(value)) as T
  }
}

function findPlayer(session: GameSession, playerId: string): PlayerState | undefined {
  return session.players.find((player) => player.id === playerId)
}

function componentBucket(session: GameSession, playerId: string | undefined): ComponentInstance[] | undefined {
  if (!playerId) return session.globalComponents
  return findPlayer(session, playerId)?.components
}

function upsertComponent(bucket: ComponentInstance[], componentId: string): ComponentInstance {
  const existing = bucket.find((component) => component.componentId === componentId)
  if (existing) return existing
  const created: ComponentInstance = { componentId, owned: true, provenance: 'user' }
  bucket.push(created)
  return created
}

function ensureTile(session: GameSession, position: HexCoord): HexTile {
  const key = tileKey(position)
  const existing = session.map.tiles[key]
  if (existing) return existing
  const created: HexTile = { position, knowledge: 'unknown', planets: [], spaceUnits: [], tokens: [] }
  session.map.tiles[key] = created
  return created
}

function ensurePlanet(tile: HexTile, planetId: string): PlanetState {
  const existing = tile.planets.find((planet) => planet.planetId === planetId)
  if (existing) return existing
  const created: PlanetState = { planetId, attachments: [], units: [] }
  tile.planets.push(created)
  return created
}

function unitBucket(tile: HexTile, planetId: string | undefined): UnitPlacement[] {
  return planetId ? ensurePlanet(tile, planetId).units : tile.spaceUnits
}

function matchUnit(unit: UnitPlacement, unitKey: string, ownerId: string | undefined): boolean {
  return unit.unitKey === unitKey && unit.ownerId === ownerId
}

function pushLog(session: GameSession, kind: string, summary: string): void {
  session.log.push({ id: generateId('log'), at: new Date().toISOString(), kind, summary })
  if (session.log.length > LOG_LIMIT) session.log.splice(0, session.log.length - LOG_LIMIT)
}

function locationLabel(position: HexCoord, planetId?: string): string {
  return planetId ? `${planetId} (${tileKey(position)})` : `space area ${tileKey(position)}`
}

/** Applies a mutation immutably and appends an event-log entry. */
export function applyMutation(input: GameSession, mutation: SessionMutation): MutationResult {
  const session = clone(input)
  let summary: string = mutation.kind

  switch (mutation.kind) {
    case 'RENAME_SESSION':
      session.name = mutation.name.trim() || session.name
      summary = `Renamed session to ${session.name}`
      break
    case 'SET_RULESET':
      session.ruleset = { ...session.ruleset, ...mutation.ruleset }
      summary = 'Updated ruleset'
      break
    case 'SET_ROUND':
      session.round = mutation.round
      summary = mutation.round === undefined ? 'Cleared round' : `Round ${mutation.round}`
      break
    case 'SET_PHASE':
      session.phase = mutation.phase
      summary = mutation.phase ? `${mutation.phase} phase` : 'Cleared phase'
      break
    case 'SET_ACTIVE_PLAYER':
      session.activePlayerId = mutation.playerId
      summary = 'Changed active player'
      break
    case 'ADD_PLAYER': {
      const player: PlayerState = {
        id: mutation.player.id ?? generateId('player'),
        isLocal: mutation.player.isLocal ?? session.players.length === 0,
        technologyIds: mutation.player.technologyIds ?? [],
        technologyKnowledge: mutation.player.technologyKnowledge ?? 'partial',
        components: mutation.player.components ?? [],
        scoredObjectiveIds: mutation.player.scoredObjectiveIds ?? [],
        name: mutation.player.name,
        seat: mutation.player.seat ?? session.players.length + 1,
        color: mutation.player.color,
        factionId: mutation.player.factionId,
      }
      if (player.isLocal) for (const other of session.players) other.isLocal = false
      session.players.push(player)
      summary = `Added player ${player.name ?? player.factionId ?? player.id}`
      break
    }
    case 'UPDATE_PLAYER': {
      const player = findPlayer(session, mutation.playerId)
      if (player) Object.assign(player, mutation.patch, { id: player.id })
      summary = 'Updated player'
      break
    }
    case 'REMOVE_PLAYER': {
      session.players = session.players.filter((player) => player.id !== mutation.playerId)
      if (session.players.length > 0 && !session.players.some((player) => player.isLocal)) session.players[0].isLocal = true
      summary = 'Removed player'
      break
    }
    case 'SET_LOCAL_PLAYER':
      for (const player of session.players) player.isLocal = player.id === mutation.playerId
      summary = `Set local player to ${localPlayer(session)?.name ?? mutation.playerId}`
      break
    case 'ADD_TECHNOLOGY': {
      const player = findPlayer(session, mutation.playerId)
      if (player && !player.technologyIds.includes(mutation.technologyId)) player.technologyIds.push(mutation.technologyId)
      summary = `Recorded technology ${mutation.technologyId}`
      break
    }
    case 'REMOVE_TECHNOLOGY': {
      const player = findPlayer(session, mutation.playerId)
      if (player) player.technologyIds = player.technologyIds.filter((id) => id !== mutation.technologyId)
      summary = `Removed technology ${mutation.technologyId}`
      break
    }
    case 'SET_TECHNOLOGY_KNOWLEDGE': {
      const player = findPlayer(session, mutation.playerId)
      if (player) player.technologyKnowledge = mutation.knowledge
      summary = `Technology list marked ${mutation.knowledge}`
      break
    }
    case 'ADD_COMPONENT': {
      const bucket = componentBucket(session, mutation.playerId)
      if (bucket) {
        const existing = bucket.findIndex((component) => component.componentId === mutation.component.componentId)
        if (existing >= 0) bucket[existing] = { ...bucket[existing], ...mutation.component }
        else bucket.push(mutation.component)
      }
      summary = `Added ${mutation.component.componentId}`
      break
    }
    case 'REMOVE_COMPONENT': {
      const bucket = componentBucket(session, mutation.playerId)
      if (bucket) {
        const index = bucket.findIndex((component) => component.componentId === mutation.componentId)
        if (index >= 0) bucket.splice(index, 1)
      }
      summary = `Removed ${mutation.componentId}`
      break
    }
    case 'READY_COMPONENT':
    case 'EXHAUST_COMPONENT': {
      const bucket = componentBucket(session, mutation.playerId)
      if (bucket) upsertComponent(bucket, mutation.componentId).readyState = mutation.kind === 'READY_COMPONENT' ? 'ready' : 'exhausted'
      summary = `${mutation.kind === 'READY_COMPONENT' ? 'Readied' : 'Exhausted'} ${mutation.componentId}`
      break
    }
    case 'LOCK_COMPONENT':
    case 'UNLOCK_COMPONENT': {
      const bucket = componentBucket(session, mutation.playerId)
      if (bucket) upsertComponent(bucket, mutation.componentId).unlockState = mutation.kind === 'LOCK_COMPONENT' ? 'locked' : 'unlocked'
      summary = `${mutation.kind === 'LOCK_COMPONENT' ? 'Locked' : 'Unlocked'} ${mutation.componentId}`
      break
    }
    case 'PURGE_COMPONENT': {
      const bucket = componentBucket(session, mutation.playerId)
      if (bucket) upsertComponent(bucket, mutation.componentId).purged = true
      summary = `Purged ${mutation.componentId}`
      break
    }
    case 'MARK_USED': {
      const bucket = componentBucket(session, mutation.playerId)
      if (bucket) upsertComponent(bucket, mutation.componentId).usageState = mutation.scope
      summary = `Used ${mutation.componentId}`
      break
    }
    case 'CLEAR_USED': {
      const bucket = componentBucket(session, mutation.playerId)
      if (bucket) upsertComponent(bucket, mutation.componentId).usageState = 'available'
      summary = `Reset ${mutation.componentId}`
      break
    }
    case 'INCREMENT_COUNTER':
    case 'DECREMENT_COUNTER': {
      const bucket = componentBucket(session, mutation.playerId)
      if (bucket) {
        const component = upsertComponent(bucket, mutation.componentId)
        const step = (mutation.by ?? 1) * (mutation.kind === 'INCREMENT_COUNTER' ? 1 : -1)
        component.counters = { ...component.counters, [mutation.counter]: (component.counters?.[mutation.counter] ?? 0) + step }
      }
      summary = `Adjusted ${mutation.counter}`
      break
    }
    case 'SET_TILE': {
      const tile = ensureTile(session, mutation.position)
      tile.tileId = mutation.tileId
      tile.rotation = mutation.rotation
      tile.knowledge = mutation.knowledge ?? (mutation.tileId ? 'known' : 'unknown')
      summary = `Set tile ${mutation.tileId ?? 'unknown'} at ${tileKey(mutation.position)}`
      break
    }
    case 'REMOVE_TILE':
      delete session.map.tiles[tileKey(mutation.position)]
      summary = `Cleared ${tileKey(mutation.position)}`
      break
    case 'ADD_TOKEN': {
      const tile = ensureTile(session, mutation.position)
      tile.tokens.push(mutation.token)
      summary = `Added ${mutation.token.kind} token`
      break
    }
    case 'REMOVE_TOKEN': {
      const tile = ensureTile(session, mutation.position)
      tile.tokens = tile.tokens.filter((token) => token.kind !== mutation.kind_)
      summary = `Removed ${mutation.kind_} token`
      break
    }
    case 'SET_PLANET_CONTROL': {
      const planet = ensurePlanet(ensureTile(session, mutation.position), mutation.planetId)
      planet.controllerId = mutation.controllerId
      summary = `${mutation.planetId} control ${mutation.controllerId ?? 'unknown'}`
      break
    }
    case 'ADD_ATTACHMENT': {
      const planet = ensurePlanet(ensureTile(session, mutation.position), mutation.planetId)
      if (!planet.attachments.includes(mutation.attachment)) planet.attachments.push(mutation.attachment)
      summary = `Attached ${mutation.attachment} to ${mutation.planetId}`
      break
    }
    case 'REMOVE_ATTACHMENT': {
      const planet = ensurePlanet(ensureTile(session, mutation.position), mutation.planetId)
      planet.attachments = planet.attachments.filter((attachment) => attachment !== mutation.attachment)
      summary = `Removed ${mutation.attachment}`
      break
    }
    case 'SET_SLEEPER': {
      const planet = ensurePlanet(ensureTile(session, mutation.position), mutation.planetId)
      planet.hasSleeperToken = mutation.present
      summary = `Sleeper on ${mutation.planetId}: ${mutation.present ?? 'unknown'}`
      break
    }
    case 'PLACE_UNITS': {
      const tile = ensureTile(session, mutation.position)
      const bucket = unitBucket(tile, mutation.planetId)
      const existing = bucket.find((unit) => matchUnit(unit, mutation.unitKey, mutation.ownerId) && unit.upgraded === mutation.upgraded)
      if (existing) existing.count += mutation.count
      else
        bucket.push({
          id: generateId('unit'),
          unitKey: mutation.unitKey,
          ownerId: mutation.ownerId,
          count: mutation.count,
          upgraded: mutation.upgraded,
          provenance: 'user',
        })
      summary = `Placed ${mutation.count} ${mutation.unitKey} in ${locationLabel(mutation.position, mutation.planetId)}`
      break
    }
    case 'REMOVE_UNITS': {
      const tile = ensureTile(session, mutation.position)
      const bucket = unitBucket(tile, mutation.planetId)
      for (const unit of bucket) {
        if (!matchUnit(unit, mutation.unitKey, mutation.ownerId)) continue
        unit.count -= mutation.count
        break
      }
      const remaining = bucket.filter((unit) => unit.count > 0)
      if (mutation.planetId) ensurePlanet(tile, mutation.planetId).units = remaining
      else tile.spaceUnits = remaining
      summary = `Removed ${mutation.count} ${mutation.unitKey} from ${locationLabel(mutation.position, mutation.planetId)}`
      break
    }
    case 'SET_UNIT_DAMAGE': {
      const tile = ensureTile(session, mutation.position)
      const unit = unitBucket(tile, mutation.planetId).find((candidate) => matchUnit(candidate, mutation.unitKey, mutation.ownerId))
      if (unit) unit.damaged = mutation.damaged
      summary = `Damaged ${mutation.unitKey} x${mutation.damaged}`
      break
    }
    case 'REVEAL_OBJECTIVE': {
      if (!session.revealedObjectives.some((objective) => objective.objectiveId === mutation.objectiveId)) {
        session.revealedObjectives.push({ objectiveId: mutation.objectiveId, stage: mutation.stage, revealedRound: session.round })
      }
      summary = `Revealed ${mutation.objectiveId}`
      break
    }
    case 'HIDE_OBJECTIVE':
      session.revealedObjectives = session.revealedObjectives.filter((objective) => objective.objectiveId !== mutation.objectiveId)
      summary = `Hid ${mutation.objectiveId}`
      break
    case 'SCORE_OBJECTIVE': {
      const player = findPlayer(session, mutation.playerId)
      if (player && !player.scoredObjectiveIds.includes(mutation.objectiveId)) player.scoredObjectiveIds.push(mutation.objectiveId)
      summary = `Scored ${mutation.objectiveId}`
      break
    }
    case 'UNSCORE_OBJECTIVE': {
      const player = findPlayer(session, mutation.playerId)
      if (player) player.scoredObjectiveIds = player.scoredObjectiveIds.filter((id) => id !== mutation.objectiveId)
      summary = `Unscored ${mutation.objectiveId}`
      break
    }
    case 'SET_DECK_REMAINING': {
      const deck = session.decks.exploration.find((entry) => entry.trait === mutation.trait)
      if (deck) deck.remaining = mutation.remaining
      else session.decks.exploration.push({ trait: mutation.trait as never, remaining: mutation.remaining })
      summary = `Updated ${mutation.trait} deck`
      break
    }
  }

  session.updatedAt = new Date().toISOString()
  pushLog(session, mutation.kind, summary)
  return { session, summary }
}

/** Applies a batch atomically: any failure leaves the input untouched. */
export function applyMutations(session: GameSession, mutations: SessionMutation[]): GameSession {
  return mutations.reduce((current, mutation) => applyMutation(current, mutation).session, session)
}
