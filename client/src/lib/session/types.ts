/**
 * Canonical persistent game-session model.
 *
 * Partial by design. `undefined` always means "unknown", never zero, none, or
 * false. Downstream features must surface uncertainty instead of assuming an
 * omitted fact is absent.
 */

export const SESSION_SCHEMA_VERSION = 2

export interface Ruleset {
  prophecyOfKings: boolean
  thundersEdge: boolean
  twilightsFall: boolean
  codices: string[]
}

export type ReadyState = 'ready' | 'exhausted'
export type UnlockState = 'locked' | 'unlocked'
export type UsageState = 'available' | 'usedThisTurn' | 'usedThisRound' | 'usedThisGame'
export type Provenance = 'user' | 'inferred' | 'setup'

/** A per-session instance of a static catalog component. */
export interface ComponentInstance {
  /** Stable catalog id shared with the component catalog. */
  componentId: string
  owned: boolean
  readyState?: ReadyState
  unlockState?: UnlockState
  usageState?: UsageState
  purged?: boolean
  counters?: Record<string, number>
  provenance?: Provenance
}

/** Units placed in a system's space area or on a planet. */
export interface UnitPlacement {
  id: string
  /** Catalog unit key, e.g. `space dock`, `dreadnought`, `flagship`. */
  unitKey: string
  /** Owning player id; unknown when omitted. */
  ownerId?: string
  count: number
  /** How many of `count` are damaged (sustain used). */
  damaged?: number
  /** True for the upgraded tier, e.g. Floating Factory II. */
  upgraded?: boolean
  provenance?: Provenance
}

export interface PlanetState {
  planetId: string
  /** Unknown when omitted; never inferred as uncontrolled. */
  controllerId?: string
  exhausted?: boolean
  attachments: string[]
  units: UnitPlacement[]
  hasSleeperToken?: boolean
}

export type TokenKind =
  | 'frontier'
  | 'alpha-wormhole'
  | 'beta-wormhole'
  | 'gamma-wormhole'
  | 'sleeper'
  | 'command'
  | 'custom'

export interface MapToken {
  kind: TokenKind
  ownerId?: string
  label?: string
}

export interface HexCoord {
  q: number
  r: number
}

export type TileKnowledge = 'known' | 'unknown' | 'empty'

export interface HexTile {
  position: HexCoord
  /** Catalog tile id / printed tile number. Unknown when omitted. */
  tileId?: string
  knowledge: TileKnowledge
  rotation?: number
  planets: PlanetState[]
  /**
   * Units in the system's space area. Structures live here too: the Clan of
   * Saar's Floating Factory is a space dock placed in the space area rather
   * than on a planet.
   */
  spaceUnits: UnitPlacement[]
  tokens: MapToken[]
}

export interface MapState {
  /** Keyed by `q,r`. */
  tiles: Record<string, HexTile>
}

export type TechnologyKnowledge = 'complete' | 'partial'

export interface PlayerState {
  id: string
  name?: string
  seat?: number
  color?: string
  /** Catalog faction id; unknown when omitted. */
  factionId?: string
  isLocal: boolean
  /** Technology ids recorded as owned. Never treat absence as "not owned". */
  technologyIds: string[]
  /** Whether `technologyIds` is exhaustive or merely what has been observed. */
  technologyKnowledge: TechnologyKnowledge
  components: ComponentInstance[]
  strategyCardIds?: string[]
  commandTokens?: { tactics?: number; fleet?: number; strategy?: number }
  tradeGoods?: number
  commodities?: number
  /** Objective ids the player has actually scored (authoritative history). */
  scoredObjectiveIds: string[]
  victoryPoints?: number
}

export type ExplorationTrait = 'cultural' | 'hazardous' | 'industrial' | 'frontier'

export interface ExplorationDeckState {
  trait: ExplorationTrait
  /** Remaining copies keyed by exploration card name. Unknown when omitted. */
  remaining?: Record<string, number>
}

export interface DeckState {
  exploration: ExplorationDeckState[]
}

export type PhaseId = 'strategy' | 'action' | 'status' | 'agenda'

export interface ObjectiveRecord {
  objectiveId: string
  stage?: string
  revealedRound?: number
}

export interface SessionLogEntry {
  id: string
  at: string
  kind: string
  summary: string
}

export interface GameSession {
  id: string
  name: string
  schemaVersion: number
  createdAt: string
  updatedAt: string
  ruleset: Ruleset
  round?: number
  phase?: PhaseId
  activePlayerId?: string
  players: PlayerState[]
  map: MapState
  decks: DeckState
  revealedObjectives: ObjectiveRecord[]
  globalComponents: ComponentInstance[]
  log: SessionLogEntry[]
}

export interface SessionIndexEntry {
  id: string
  name: string
  updatedAt: string
}

export function tileKey(position: HexCoord): string {
  return `${position.q},${position.r}`
}

export function parseTileKey(key: string): HexCoord {
  const [q, r] = key.split(',').map((part) => Number.parseInt(part, 10))
  return { q: Number.isFinite(q) ? q : 0, r: Number.isFinite(r) ? r : 0 }
}

export function localPlayer(session: GameSession): PlayerState | undefined {
  return session.players.find((player) => player.isLocal)
}
