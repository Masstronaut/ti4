export const GAME_EVENTS = [
  'GAME_START',
  'ROUND_START',
  'ROUND_END',
  'PHASE_START',
  'PHASE_END',
  'TURN_START',
  'TURN_END',
  'PLAYER_PASSES',
  'STRATEGY_PHASE_START',
  'STRATEGY_CARD_SELECTED',
  'ALL_STRATEGY_CARDS_SELECTED',
  'STRATEGY_PHASE_END',
  'ACTION_PHASE_START',
  'ACTION_START',
  'ACTION_END',
  'STATUS_PHASE_START',
  'STATUS_PHASE_END',
  'TACTICAL_ACTION',
  'STRATEGIC_ACTION',
  'COMPONENT_ACTION',
  'SYSTEM_ACTIVATED',
  'MOVEMENT_START',
  'SHIP_MOVED',
  'MOVEMENT_END',
  'SPACE_CANNON_OFFENSE',
  'SPACE_COMBAT_START',
  'SPACE_COMBAT_ROUND_START',
  'COMBAT_DICE_ROLLED',
  'HITS_ASSIGNED',
  'UNIT_DESTROYED',
  'SUSTAIN_DAMAGE',
  'RETREAT_DECLARED',
  'SPACE_COMBAT_ROUND_END',
  'SPACE_COMBAT_WON',
  'SPACE_COMBAT_END',
  'INVASION_START',
  'BOMBARDMENT',
  'COMMIT_GROUND_FORCES',
  'SPACE_CANNON_DEFENSE',
  'GROUND_COMBAT_START',
  'GROUND_COMBAT_ROUND_START',
  'GROUND_COMBAT_ROUND_END',
  'GROUND_COMBAT_WON',
  'GROUND_COMBAT_END',
  'PLANET_CONTROL_GAINED',
  'PLANET_CONTROL_LOST',
  'PRODUCTION_START',
  'UNIT_PRODUCED',
  'PRODUCTION_END',
  'TACTICAL_ACTION_END',
  'RESEARCH_START',
  'TECHNOLOGY_RESEARCHED',
  'UNIT_UPGRADE_RESEARCHED',
  'RESEARCH_END',
  'PLANET_EXPLORED',
  'EXPLORATION_CARD_RESOLVED',
  'FRAGMENT_GAINED',
  'FRAGMENT_PURGED',
  'RELIC_GAINED',
  'RELIC_USED',
  'TRADE_GOODS_GAINED',
  'TRADE_GOODS_SPENT',
  'COMMODITIES_REPLENISHED',
  'COMMODITIES_GAINED',
  'COMMODITIES_TRADED',
  'COMMAND_TOKEN_GAINED',
  'COMMAND_TOKEN_SPENT',
  'PLANET_EXHAUSTED',
  'PLANET_READIED',
  'TRANSACTION_START',
  'TRANSACTION_END',
  'STRATEGY_CARD_PRIMARY_START',
  'STRATEGY_CARD_PRIMARY_END',
  'STRATEGY_CARD_SECONDARY_START',
  'STRATEGY_CARD_SECONDARY_END',
  'AGENDA_PHASE_START',
  'AGENDA_REVEALED',
  'BEFORE_VOTING',
  'VOTING_START',
  'VOTE_CAST',
  'VOTING_END',
  'AGENDA_OUTCOME_DETERMINED',
  'AGENDA_RESOLVED',
  'AGENDA_PHASE_END',
  'OBJECTIVE_SCORING',
  'PUBLIC_OBJECTIVE_SCORED',
  'SECRET_OBJECTIVE_SCORED',
  'PUBLIC_OBJECTIVE_REVEALED',
  'ACTION_CARDS_DRAWN',
  'COMMAND_TOKENS_REMOVED',
  'COMMAND_TOKENS_GAINED',
  'COMMAND_TOKENS_REDISTRIBUTED',
  'COMPONENTS_READIED',
  'UNITS_REPAIRED',
  'STRATEGY_CARDS_RETURNED',
] as const

export type GameEventType = (typeof GAME_EVENTS)[number]

export type ActingSide = 'local' | 'another' | 'unknown'

export interface GameEventContext {
  localPlayerId?: string
  activePlayerId?: string
  actingPlayerId?: string
  playerId?: string
  targetPlayerId?: string
  saarPlayerId?: string
  winnerPlayerId?: string
  controllerPlayerId?: string
  participantPlayerIds?: string[]
  otherParticipantPlayerIds?: string[]
  actingSide?: ActingSide
  phase?: 'strategy' | 'action' | 'status' | 'agenda'
  strategyCard?: string
  planetTrait?: 'cultural' | 'hazardous' | 'industrial' | 'frontier'
  componentId?: string
  unitType?: string
  producedUnitTypes?: string[]
  combatType?: 'space' | 'ground'
  isPrimary?: boolean
  isSecondary?: boolean
}

export function isGameEventType(value: string): value is GameEventType {
  return GAME_EVENTS.includes(value as GameEventType)
}
