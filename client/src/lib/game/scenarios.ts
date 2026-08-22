import type { GameEventContext, GameEventType } from './events'

export interface ScenarioDefinition {
  id: string
  name: string
  timing: string
  description: string
  events: GameEventType[]
  defaultContext?: GameEventContext
  aliases?: string[]
}

export const SCENARIOS: readonly ScenarioDefinition[] = [
  { id: 'start-local-turn', name: 'Start your turn', timing: 'Start of your turn', description: 'Start the local player\'s turn during the action phase.', events: ['TURN_START', 'ACTION_START'], defaultContext: { actingSide: 'local', phase: 'action' }, aliases: ['turn start action phase'] },
  { id: 'end-local-turn', name: 'End your turn', timing: 'End of your turn', description: 'End the local player\'s turn.', events: ['TURN_END'], defaultContext: { actingSide: 'local', phase: 'action' } },
  { id: 'start-another-turn', name: 'Start another player\'s turn', timing: 'Start of another player\'s turn', description: 'A different player starts their action-phase turn.', events: ['TURN_START', 'ACTION_START'], defaultContext: { actingSide: 'another', phase: 'action' } },
  { id: 'end-another-turn', name: 'End another player\'s turn', timing: 'End of another player\'s turn', description: 'A different player ends their turn.', events: ['TURN_END'], defaultContext: { actingSide: 'another', phase: 'action' } },
  { id: 'activate-system', name: 'Activate a system', timing: 'When you activate a system', description: 'A tactical action system activation.', events: ['TACTICAL_ACTION', 'SYSTEM_ACTIVATED', 'TACTICAL_ACTION_END'], defaultContext: { actingSide: 'local', phase: 'action' } },
  { id: 'another-activates-system', name: 'Another player activates a system', timing: 'When another player activates a system', description: 'A non-local player activates a system.', events: ['TACTICAL_ACTION', 'SYSTEM_ACTIVATED', 'TACTICAL_ACTION_END'], defaultContext: { actingSide: 'another', phase: 'action' } },
  { id: 'move-ships', name: 'Move ships', timing: 'Movement', description: 'Ship movement during a tactical action.', events: ['MOVEMENT_START', 'SHIP_MOVED', 'MOVEMENT_END'], defaultContext: { actingSide: 'local', phase: 'action' } },
  { id: 'another-moves-ships', name: 'Another player moves ships', timing: 'Another player moves ships', description: 'A non-local player moves ships.', events: ['MOVEMENT_START', 'SHIP_MOVED', 'MOVEMENT_END'], defaultContext: { actingSide: 'another', phase: 'action' } },
  { id: 'component-action', name: 'Take an action', timing: 'Action abilities', description: 'Resolve one of your action abilities: leaders, breakthroughs, faction pieces.', events: ['COMPONENT_ACTION'], defaultContext: { actingSide: 'local', phase: 'action' }, aliases: ['use ability action leader hero breakthrough'] },
  { id: 'space-combat', name: 'Space combat', timing: 'Space combat', description: 'A space combat involving you.', events: ['SPACE_CANNON_OFFENSE', 'SPACE_COMBAT_START', 'SPACE_COMBAT_ROUND_START', 'COMBAT_DICE_ROLLED', 'HITS_ASSIGNED', 'SUSTAIN_DAMAGE', 'RETREAT_DECLARED', 'SPACE_COMBAT_ROUND_END', 'SPACE_COMBAT_END'], defaultContext: { actingSide: 'local', combatType: 'space' } },
  { id: 'other-space-combat', name: 'Space combat between other players', timing: 'Other players\' space combat', description: 'Space combat that does not involve you.', events: ['SPACE_COMBAT_START', 'SPACE_COMBAT_ROUND_START', 'COMBAT_DICE_ROLLED', 'HITS_ASSIGNED', 'SUSTAIN_DAMAGE', 'RETREAT_DECLARED', 'SPACE_COMBAT_ROUND_END', 'SPACE_COMBAT_END'], defaultContext: { actingSide: 'another', combatType: 'space', participantPlayerIds: [] } },
  { id: 'won-space-combat', name: 'Won space combat', timing: 'After you win space combat', description: 'The local player won a space combat.', events: ['SPACE_COMBAT_WON', 'SPACE_COMBAT_END'], defaultContext: { actingSide: 'local', combatType: 'space' } },
  { id: 'ground-combat', name: 'Ground combat', timing: 'Ground combat', description: 'A ground combat involving you.', events: ['INVASION_START', 'BOMBARDMENT', 'COMMIT_GROUND_FORCES', 'SPACE_CANNON_DEFENSE', 'GROUND_COMBAT_START', 'GROUND_COMBAT_ROUND_START', 'COMBAT_DICE_ROLLED', 'HITS_ASSIGNED', 'SUSTAIN_DAMAGE', 'GROUND_COMBAT_ROUND_END', 'GROUND_COMBAT_WON', 'GROUND_COMBAT_END'], defaultContext: { actingSide: 'local', combatType: 'ground' } },
  { id: 'other-ground-combat', name: 'Ground combat between other players', timing: 'Other players\' ground combat', description: 'Ground combat that does not involve you.', events: ['INVASION_START', 'BOMBARDMENT', 'COMMIT_GROUND_FORCES', 'SPACE_CANNON_DEFENSE', 'GROUND_COMBAT_START', 'GROUND_COMBAT_ROUND_START', 'COMBAT_DICE_ROLLED', 'HITS_ASSIGNED', 'SUSTAIN_DAMAGE', 'GROUND_COMBAT_ROUND_END', 'GROUND_COMBAT_END'], defaultContext: { actingSide: 'another', combatType: 'ground', participantPlayerIds: [] } },
  { id: 'won-ground-combat', name: 'Won ground combat', timing: 'After you win ground combat', description: 'The local player won ground combat and may gain control of a planet.', events: ['GROUND_COMBAT_WON', 'GROUND_COMBAT_END', 'PLANET_CONTROL_GAINED'], defaultContext: { actingSide: 'local', combatType: 'ground' } },
  { id: 'take-control-planet', name: 'Take control of a planet', timing: 'After you gain control of a planet', description: 'The local player gains control of a planet.', events: ['PLANET_CONTROL_GAINED'], defaultContext: { actingSide: 'local' }, aliases: ['capture planet gain planet control'] },
  { id: 'explore-planet', name: 'Explore a planet', timing: 'Explore a planet', description: 'The local player explores a planet, including effects that care about taking control when applicable.', events: ['PLANET_EXPLORED', 'EXPLORATION_CARD_RESOLVED', 'PLANET_CONTROL_GAINED'], defaultContext: { actingSide: 'local' } },
  { id: 'produce-units', name: 'Produce units', timing: 'Production', description: 'One or more of your units use PRODUCTION.', events: ['PRODUCTION_START', 'UNIT_PRODUCED', 'PRODUCTION_END'], defaultContext: { actingSide: 'local', phase: 'action' } },
  { id: 'research-technology', name: 'Research technology', timing: 'Research technology', description: 'Research a technology or unit upgrade.', events: ['RESEARCH_START', 'TECHNOLOGY_RESEARCHED', 'UNIT_UPGRADE_RESEARCHED', 'RESEARCH_END'], defaultContext: { actingSide: 'local' } },
  { id: 'gain-trade-goods', name: 'Gain trade goods', timing: 'Gain trade goods', description: 'Gain trade goods or make an economy exchange.', events: ['TRADE_GOODS_GAINED', 'TRANSACTION_START', 'TRANSACTION_END'], defaultContext: { actingSide: 'local' } },
  { id: 'transaction', name: 'Make a transaction', timing: 'Transaction', description: 'Negotiate or resolve a transaction.', events: ['TRANSACTION_START', 'COMMODITIES_TRADED', 'TRANSACTION_END'], defaultContext: { actingSide: 'local' } },
  { id: 'strategy-card-primary', name: 'Strategy card primary', timing: 'Strategy card primary', description: 'Resolve a strategy card primary ability.', events: ['STRATEGY_CARD_PRIMARY_START', 'STRATEGY_CARD_PRIMARY_END'], defaultContext: { actingSide: 'local', isPrimary: true } },
  { id: 'strategy-card-secondary', name: 'Strategy card secondary', timing: 'Strategy card secondary', description: 'Resolve a strategy card secondary ability.', events: ['STRATEGY_CARD_SECONDARY_START', 'STRATEGY_CARD_SECONDARY_END', 'STRATEGY_PHASE_END'], defaultContext: { actingSide: 'local', isSecondary: true } },
  { id: 'agenda-revealed', name: 'Agenda revealed', timing: 'When an agenda is revealed', description: 'An agenda is revealed before voting.', events: ['AGENDA_REVEALED', 'BEFORE_VOTING'], defaultContext: { phase: 'agenda' } },
  { id: 'agenda-voting', name: 'Agenda voting', timing: 'Voting', description: 'Players cast votes on an agenda.', events: ['VOTING_START', 'VOTE_CAST', 'VOTING_END'], defaultContext: { phase: 'agenda', actingSide: 'local' } },
  { id: 'agenda-resolved', name: 'Agenda resolved', timing: 'Agenda resolved', description: 'An agenda outcome is determined and resolved.', events: ['AGENDA_OUTCOME_DETERMINED', 'AGENDA_RESOLVED'], defaultContext: { phase: 'agenda' } },
  { id: 'start-status-phase', name: 'Start status phase', timing: 'Start of the status phase', description: 'The status phase begins.', events: ['STATUS_PHASE_START', 'COMMAND_TOKENS_GAINED'], defaultContext: { phase: 'status' } },
  { id: 'score-objectives', name: 'Score objectives', timing: 'Score objectives', description: 'Players score public or secret objectives.', events: ['OBJECTIVE_SCORING', 'PUBLIC_OBJECTIVE_SCORED', 'SECRET_OBJECTIVE_SCORED'], defaultContext: { phase: 'status', actingSide: 'local' } },
  { id: 'end-round', name: 'End round', timing: 'End of the round', description: 'Round cleanup, readying, repairs, and strategy cards returned.', events: ['ROUND_END', 'STATUS_PHASE_END', 'COMPONENTS_READIED', 'UNITS_REPAIRED', 'STRATEGY_CARDS_RETURNED'], defaultContext: { phase: 'status' } },
] as const

export type ScenarioId = string

export function getScenario(id: string): ScenarioDefinition | undefined {
  return SCENARIOS.find((scenario) => scenario.id === id)
}

export function searchScenarios(query: string): ScenarioDefinition[] {
  const needle = query.trim().toLocaleLowerCase()
  if (!needle) return [...SCENARIOS]
  return SCENARIOS.filter((scenario) => [
    scenario.name,
    scenario.timing,
    scenario.description,
    ...(scenario.aliases ?? []),
  ].some((value) => value.toLocaleLowerCase().includes(needle)))
}
