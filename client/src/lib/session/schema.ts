import {
  SESSION_SCHEMA_VERSION,
  type ComponentInstance,
  type GameSession,
  type HexTile,
  type MapState,
  type PlanetState,
  type PlayerState,
  type Ruleset,
  type UnitPlacement,
} from './types'

/**
 * Schema creation, validation, and forward migration.
 *
 * Migrations must be additive and lossless: an older session is upgraded in
 * place and any field the old schema could not express becomes `undefined`
 * (unknown) rather than a fabricated default.
 */

export interface CreateSessionInput {
  name?: string
  ruleset?: Partial<Ruleset>
  players?: Array<Partial<PlayerState> & { isLocal?: boolean }>
  id?: string
  now?: () => Date
  makeId?: () => string
}

let idCounter = 0

export function generateId(prefix = 'id'): string {
  const random =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  idCounter += 1
  return `${prefix}_${random}${idCounter.toString(36)}`
}

export function defaultRuleset(overrides: Partial<Ruleset> = {}): Ruleset {
  return {
    prophecyOfKings: overrides.prophecyOfKings ?? true,
    thundersEdge: overrides.thundersEdge ?? false,
    twilightsFall: overrides.twilightsFall ?? false,
    codices: overrides.codices ?? [],
  }
}

export function createPlayer(input: Partial<PlayerState> = {}): PlayerState {
  return {
    id: input.id ?? generateId('player'),
    name: input.name,
    seat: input.seat,
    color: input.color,
    factionId: input.factionId,
    isLocal: input.isLocal ?? false,
    technologyIds: input.technologyIds ?? [],
    technologyKnowledge: input.technologyKnowledge ?? 'partial',
    components: input.components ?? [],
    strategyCardIds: input.strategyCardIds,
    commandTokens: input.commandTokens,
    tradeGoods: input.tradeGoods,
    commodities: input.commodities,
    scoredObjectiveIds: input.scoredObjectiveIds ?? [],
    victoryPoints: input.victoryPoints,
  }
}

export function createSession(input: CreateSessionInput = {}): GameSession {
  const now = (input.now ?? (() => new Date()))().toISOString()
  const players = (input.players ?? []).map((player) => createPlayer(player))
  if (players.length > 0 && !players.some((player) => player.isLocal)) players[0].isLocal = true

  return {
    id: input.id ?? generateId('session'),
    name: input.name?.trim() || 'New game',
    schemaVersion: SESSION_SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    ruleset: defaultRuleset(input.ruleset),
    round: undefined,
    phase: undefined,
    activePlayerId: undefined,
    players,
    map: { tiles: {} },
    decks: { exploration: [] },
    revealedObjectives: [],
    globalComponents: [],
    log: [],
  }
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function normalizeUnit(value: unknown): UnitPlacement | undefined {
  const raw = asRecord(value)
  const unitKey = typeof raw.unitKey === 'string' ? raw.unitKey : typeof raw.unitId === 'string' ? raw.unitId : ''
  if (!unitKey) return undefined
  const count = Number(raw.count)
  return {
    id: typeof raw.id === 'string' ? raw.id : generateId('unit'),
    unitKey,
    ownerId: typeof raw.ownerId === 'string' ? raw.ownerId : undefined,
    count: Number.isFinite(count) && count > 0 ? count : 1,
    damaged: Number.isFinite(Number(raw.damaged)) ? Number(raw.damaged) : undefined,
    upgraded: typeof raw.upgraded === 'boolean' ? raw.upgraded : undefined,
    provenance: raw.provenance === 'inferred' || raw.provenance === 'setup' ? raw.provenance : 'user',
  }
}

function normalizePlanet(value: unknown): PlanetState | undefined {
  const raw = asRecord(value)
  const planetId = typeof raw.planetId === 'string' ? raw.planetId : ''
  if (!planetId) return undefined
  return {
    planetId,
    controllerId: typeof raw.controllerId === 'string' ? raw.controllerId : undefined,
    exhausted: typeof raw.exhausted === 'boolean' ? raw.exhausted : undefined,
    attachments: asArray<string>(raw.attachments).filter((item) => typeof item === 'string'),
    units: asArray(raw.units).map(normalizeUnit).filter((unit): unit is UnitPlacement => Boolean(unit)),
    hasSleeperToken: typeof raw.hasSleeperToken === 'boolean' ? raw.hasSleeperToken : undefined,
  }
}

function normalizeTile(key: string, value: unknown): HexTile {
  const raw = asRecord(value)
  const position = asRecord(raw.position)
  const [fallbackQ, fallbackR] = key.split(',').map((part) => Number.parseInt(part, 10))
  const tileId = typeof raw.tileId === 'string' && raw.tileId.trim() ? raw.tileId.trim() : undefined
  const knowledge =
    raw.knowledge === 'known' || raw.knowledge === 'unknown' || raw.knowledge === 'empty'
      ? raw.knowledge
      : tileId
        ? 'known'
        : 'unknown'

  return {
    position: {
      q: Number.isFinite(Number(position.q)) ? Number(position.q) : Number.isFinite(fallbackQ) ? fallbackQ : 0,
      r: Number.isFinite(Number(position.r)) ? Number(position.r) : Number.isFinite(fallbackR) ? fallbackR : 0,
    },
    tileId,
    knowledge,
    rotation: Number.isFinite(Number(raw.rotation)) ? Number(raw.rotation) : undefined,
    planets: asArray(raw.planets).map(normalizePlanet).filter((planet): planet is PlanetState => Boolean(planet)),
    spaceUnits: asArray(raw.spaceUnits).map(normalizeUnit).filter((unit): unit is UnitPlacement => Boolean(unit)),
    tokens: asArray(raw.tokens).filter((token) => Boolean(asRecord(token).kind)) as HexTile['tokens'],
  }
}

function normalizeMap(value: unknown): MapState {
  const raw = asRecord(asRecord(value).tiles)
  const tiles: MapState['tiles'] = {}
  for (const [key, tile] of Object.entries(raw)) tiles[key] = normalizeTile(key, tile)
  return { tiles }
}

function normalizeComponent(value: unknown): ComponentInstance | undefined {
  const raw = asRecord(value)
  const componentId = typeof raw.componentId === 'string' ? raw.componentId : ''
  if (!componentId) return undefined
  return {
    componentId,
    owned: raw.owned !== false,
    readyState: raw.readyState === 'exhausted' ? 'exhausted' : raw.readyState === 'ready' ? 'ready' : undefined,
    unlockState: raw.unlockState === 'locked' || raw.unlockState === 'unlocked' ? raw.unlockState : undefined,
    usageState:
      raw.usageState === 'usedThisTurn' ||
      raw.usageState === 'usedThisRound' ||
      raw.usageState === 'usedThisGame' ||
      raw.usageState === 'available'
        ? raw.usageState
        : undefined,
    purged: typeof raw.purged === 'boolean' ? raw.purged : undefined,
    counters: raw.counters && typeof raw.counters === 'object' ? (raw.counters as Record<string, number>) : undefined,
    provenance: raw.provenance === 'inferred' || raw.provenance === 'setup' ? raw.provenance : 'user',
  }
}

function normalizePlayer(value: unknown): PlayerState {
  const raw = asRecord(value)
  return createPlayer({
    id: typeof raw.id === 'string' ? raw.id : undefined,
    name: typeof raw.name === 'string' ? raw.name : undefined,
    seat: Number.isFinite(Number(raw.seat)) ? Number(raw.seat) : undefined,
    color: typeof raw.color === 'string' ? raw.color : undefined,
    factionId: typeof raw.factionId === 'string' && raw.factionId.trim() ? raw.factionId.trim() : undefined,
    isLocal: raw.isLocal === true,
    technologyIds: asArray<string>(raw.technologyIds).filter((item) => typeof item === 'string'),
    technologyKnowledge: raw.technologyKnowledge === 'complete' ? 'complete' : 'partial',
    components: asArray(raw.components)
      .map(normalizeComponent)
      .filter((component): component is ComponentInstance => Boolean(component)),
    strategyCardIds: Array.isArray(raw.strategyCardIds) ? (raw.strategyCardIds as string[]) : undefined,
    commandTokens: raw.commandTokens ? (raw.commandTokens as PlayerState['commandTokens']) : undefined,
    tradeGoods: Number.isFinite(Number(raw.tradeGoods)) ? Number(raw.tradeGoods) : undefined,
    commodities: Number.isFinite(Number(raw.commodities)) ? Number(raw.commodities) : undefined,
    scoredObjectiveIds: asArray<string>(raw.scoredObjectiveIds).filter((item) => typeof item === 'string'),
    victoryPoints: Number.isFinite(Number(raw.victoryPoints)) ? Number(raw.victoryPoints) : undefined,
  })
}

/**
 * Migration v1 -> v2.
 *
 * v1 stored tiles without an explicit knowledge tri-state and stored player
 * technology as an exhaustive list. Both become explicitly partial so that
 * downstream features do not read absence as certainty.
 */
function migrateV1ToV2(raw: Record<string, unknown>): Record<string, unknown> {
  const players = asArray(raw.players).map((player) => {
    const value = asRecord(player)
    return {
      ...value,
      technologyIds: asArray<string>(value.technologyIds ?? value.technologies),
      technologyKnowledge: 'partial',
    }
  })
  const tiles = asRecord(asRecord(raw.map).tiles)
  const migratedTiles: Record<string, unknown> = {}
  for (const [key, tile] of Object.entries(tiles)) {
    const value = asRecord(tile)
    migratedTiles[key] = { ...value, knowledge: value.tileId ? 'known' : 'unknown' }
  }
  return {
    ...raw,
    schemaVersion: 2,
    players,
    map: { tiles: migratedTiles },
    decks: raw.decks ?? { exploration: [] },
    revealedObjectives: raw.revealedObjectives ?? [],
    globalComponents: raw.globalComponents ?? [],
    log: raw.log ?? [],
  }
}

const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {
  1: migrateV1ToV2,
}

export class SessionMigrationError extends Error {}

/**
 * Upgrades and normalizes any persisted payload to the current schema.
 * Throws `SessionMigrationError` when the payload is unrecoverable so callers
 * can preserve the previous known-good state.
 */
export function migrateSession(input: unknown): GameSession {
  const raw = asRecord(input)
  const id = raw.id
  if (!id || typeof id !== 'string') throw new SessionMigrationError('Session payload has no id')

  let current = raw
  let version = Number(current.schemaVersion)
  if (!Number.isFinite(version) || version < 1) version = 1

  while (version < SESSION_SCHEMA_VERSION) {
    const migrate = MIGRATIONS[version]
    if (!migrate) throw new SessionMigrationError(`No migration from schema version ${version}`)
    current = migrate(current)
    const next = Number(current.schemaVersion)
    if (!Number.isFinite(next) || next <= version) throw new SessionMigrationError('Migration did not advance version')
    version = next
  }

  if (version > SESSION_SCHEMA_VERSION) {
    throw new SessionMigrationError(`Session schema version ${version} is newer than supported ${SESSION_SCHEMA_VERSION}`)
  }

  const players = asArray(current.players).map(normalizePlayer)
  if (players.length > 0 && !players.some((player) => player.isLocal)) players[0].isLocal = true

  const decks = asRecord(current.decks)
  const createdAt = typeof current.createdAt === 'string' ? current.createdAt : new Date(0).toISOString()

  return {
    id,
    name: typeof current.name === 'string' && current.name.trim() ? current.name : 'Restored game',
    schemaVersion: SESSION_SCHEMA_VERSION,
    createdAt,
    updatedAt: typeof current.updatedAt === 'string' ? current.updatedAt : createdAt,
    ruleset: defaultRuleset(asRecord(current.ruleset) as Partial<Ruleset>),
    round: Number.isFinite(Number(current.round)) ? Number(current.round) : undefined,
    phase:
      current.phase === 'strategy' || current.phase === 'action' || current.phase === 'status' || current.phase === 'agenda'
        ? current.phase
        : undefined,
    activePlayerId: typeof current.activePlayerId === 'string' ? current.activePlayerId : undefined,
    players,
    map: normalizeMap(current.map),
    decks: { exploration: asArray(decks.exploration) as GameSession['decks']['exploration'] },
    revealedObjectives: asArray(current.revealedObjectives) as GameSession['revealedObjectives'],
    globalComponents: asArray(current.globalComponents)
      .map(normalizeComponent)
      .filter((component): component is ComponentInstance => Boolean(component)),
    log: asArray(current.log) as GameSession['log'],
  }
}

export function exportSession(session: GameSession): string {
  return JSON.stringify({ format: 'ti4lookup.session', version: SESSION_SCHEMA_VERSION, session }, null, 2)
}

export function importSession(payload: string): GameSession {
  let parsed: unknown
  try {
    parsed = JSON.parse(payload)
  } catch {
    throw new SessionMigrationError('Backup is not valid JSON')
  }
  const raw = asRecord(parsed)
  const session = migrateSession(raw.session ?? raw)
  return { ...session, id: generateId('session'), name: `${session.name} (imported)` }
}
