import type { ComponentInstance, GameSession, PlayerState, ReadyState, UnlockState, UsageState } from '../session/types'
import type { GameEventContext, GameEventType } from './events'

export type ComponentType = 'factionAbility' | 'technology' | 'unitUpgrade' | 'leader' | 'unit' | 'promissoryNote' | 'breakthrough'
export type ConditionEvaluability = 'automatic' | 'userCheck' | 'informational'
export type ComponentProduct = 'base game' | 'pok' | 'codex 1' | 'codex 3' | 'thunders edge' | 'twilights fall'

export interface SourceProvenance {
  product: ComponentProduct
  version?: string
  csv: string
}

export type Predicate =
  | { kind: 'phase'; phase: NonNullable<GameEventContext['phase']> }
  | { kind: 'actingSide'; side: 'local' | 'another' | 'any' }
  | { kind: 'producedAny'; unitTypes: string[] }
  | { kind: 'scoredObjectivesAtLeast'; count: number }
  | { kind: 'spaceDocksOnBoardAtLeast'; count: number }
  | { kind: 'componentReady' }
  | { kind: 'componentUnlocked' }
  | { kind: 'componentNotPurged' }

export interface Condition {
  description: string
  evaluability: ConditionEvaluability
  predicate?: Predicate
}

export interface UsageRule {
  kind: 'exhaust' | 'purge' | 'oncePerTurn' | 'oncePerRound' | 'oncePerGame'
  resetOn?: GameEventType[]
}

export interface AcquisitionRule {
  kind: 'factionSetup' | 'technology' | 'unitUpgrade' | 'leaderUnlock' | 'breakthrough' | 'promissory'
  requirement: string
  prerequisites?: string[]
}

export type ReminderMutation =
  | { kind: 'READY_COMPONENT'; playerId?: string; componentId: string }
  | { kind: 'EXHAUST_COMPONENT'; playerId?: string; componentId: string }
  | { kind: 'LOCK_COMPONENT'; playerId?: string; componentId: string }
  | { kind: 'UNLOCK_COMPONENT'; playerId?: string; componentId: string }
  | { kind: 'PURGE_COMPONENT'; playerId?: string; componentId: string }
  | { kind: 'MARK_USED'; playerId?: string; componentId: string; scope: 'usedThisTurn' | 'usedThisRound' | 'usedThisGame' }
  | { kind: 'CLEAR_USED'; playerId?: string; componentId: string }
  | { kind: 'INCREMENT_COUNTER'; playerId?: string; componentId: string; counter: string; by?: number }
  | { kind: 'DECREMENT_COUNTER'; playerId?: string; componentId: string; counter: string; by?: number }
  | { kind: 'ADD_COMPONENT'; playerId?: string; component: ComponentInstance }
  | { kind: 'REMOVE_COMPONENT'; playerId?: string; componentId: string }

export interface EffectDefinition {
  id: string
  componentId: string
  trigger: GameEventType
  timing: string
  conditions: Condition[]
  optional: boolean
  usage?: UsageRule
  cost?: string[]
  resolution?: ReminderMutation[]
  displayText: string
  priority?: number
}

export interface ComponentDefinition {
  id: string
  name: string
  type: ComponentType
  factionId?: string
  rulesText: string
  effects: EffectDefinition[]
  acquisition?: AcquisitionRule
  source: SourceProvenance
  setup?: Pick<ComponentInstance, 'readyState' | 'unlockState' | 'usageState' | 'purged'>
}

const source = (csv: string, product: ComponentProduct): SourceProvenance => ({ csv, product })
const userCheck = (description: string): Condition => ({ description, evaluability: 'userCheck' })
const info = (description: string): Condition => ({ description, evaluability: 'informational' })
const phase = (phaseId: NonNullable<GameEventContext['phase']>): Condition => ({ description: `${phaseId} phase`, evaluability: 'automatic', predicate: { kind: 'phase', phase: phaseId } })
const acting = (side: 'local' | 'another' | 'any'): Condition => ({ description: side === 'local' ? 'You are acting.' : side === 'another' ? 'Another player is acting.' : 'Any player may be acting.', evaluability: 'automatic', predicate: { kind: 'actingSide', side } })
const unlocked: Condition = { description: 'Unlocked.', evaluability: 'automatic', predicate: { kind: 'componentUnlocked' } }
const ready: Condition = { description: 'Ready.', evaluability: 'automatic', predicate: { kind: 'componentReady' } }
const notPurged: Condition = { description: 'Not purged.', evaluability: 'automatic', predicate: { kind: 'componentNotPurged' } }

function effect(componentId: string, id: string, trigger: GameEventType, timing: string, displayText: string, conditions: Condition[] = [], extra: Partial<Omit<EffectDefinition, 'id' | 'componentId' | 'trigger' | 'timing' | 'displayText' | 'conditions' | 'optional'>> & { optional?: boolean } = {}): EffectDefinition {
  return {
    id,
    componentId,
    trigger,
    timing,
    displayText,
    conditions,
    optional: extra.optional ?? true,
    usage: extra.usage,
    cost: extra.cost,
    resolution: extra.resolution,
    priority: extra.priority,
  }
}

export const COMPONENT_DEFINITIONS: ComponentDefinition[] = [
  {
    id: 'saar-scavenge',
    name: 'Scavenge',
    type: 'factionAbility',
    factionId: 'saar',
    rulesText: 'After you gain control of a planet, gain 1 trade good.',
    source: source('faction_abilities.csv', 'base game'),
    acquisition: { kind: 'factionSetup', requirement: 'Choose The Clan of Saar.' },
    effects: [effect('saar-scavenge', 'saar-scavenge-gain-tg', 'PLANET_CONTROL_GAINED', 'AFTER YOU GAIN CONTROL OF A PLANET', 'Gain 1 trade good.', [acting('local')], { priority: 100 })],
  },
  {
    id: 'saar-nomadic',
    name: 'Nomadic',
    type: 'factionAbility',
    factionId: 'saar',
    rulesText: 'You can score objectives even if you do not control the planets in your home system.',
    source: source('faction_abilities.csv', 'base game'),
    acquisition: { kind: 'factionSetup', requirement: 'Choose The Clan of Saar.' },
    effects: [effect('saar-nomadic', 'saar-nomadic-score', 'OBJECTIVE_SCORING', 'WHEN YOU SCORE OBJECTIVES', 'You may score objectives without controlling your home-system planets.', [info('This changes objective-scoring eligibility; the app does not adjudicate objective requirements.')], { optional: false })],
  },
  {
    id: 'saar-chaos-mapping',
    name: 'Chaos Mapping',
    type: 'technology',
    factionId: 'saar',
    rulesText: 'Other players cannot activate asteroid fields that contain 1 or more of your ships. At the start of your turn during the action phase, you may produce 1 unit in a system that contains at least 1 of your units that has PRODUCTION.',
    source: source('technologies.csv', 'base game'),
    acquisition: { kind: 'technology', requirement: 'Research Saar faction technology.', prerequisites: ['blue'] },
    effects: [
      effect('saar-chaos-mapping', 'saar-chaos-mapping-produce', 'TURN_START', 'AT THE START OF YOUR TURN DURING THE ACTION PHASE', 'You may produce 1 unit in a system that contains at least 1 of your units that has PRODUCTION.', [acting('local'), phase('action'), userCheck('Requires a system with at least 1 of your units that has PRODUCTION.')], { usage: { kind: 'oncePerTurn', resetOn: ['TURN_END'] } }),
      effect('saar-chaos-mapping', 'saar-chaos-mapping-asteroids', 'SYSTEM_ACTIVATED', 'WHEN ANOTHER PLAYER WOULD ACTIVATE AN ASTEROID FIELD', 'Other players cannot activate asteroid fields that contain 1 or more of your ships.', [acting('another'), info('Restriction only matters for asteroid fields containing one or more of your ships.')], { optional: false }),
    ],
  },
  {
    id: 'saar-floating-factory-i',
    name: 'Floating Factory I',
    type: 'unit',
    factionId: 'saar',
    rulesText: 'This unit is placed in the space area instead of on a planet. This unit can move and retreat as if it were a ship. If this unit is blockaded, it is destroyed. PRODUCTION 5.',
    source: source('units.csv', 'base game'),
    acquisition: { kind: 'factionSetup', requirement: 'Choose The Clan of Saar.' },
    effects: [
      effect('saar-floating-factory-i', 'saar-floating-factory-i-move-start', 'MOVEMENT_START', 'WHEN MOVING SHIPS', 'Floating Factory I is in the space area, moves and retreats as a ship, move 1, capacity 4.', [acting('local'), userCheck('Check whether a Floating Factory is moving or retreating.')], { optional: false }),
      effect('saar-floating-factory-i', 'saar-floating-factory-i-ship-moved', 'SHIP_MOVED', 'AFTER A FLOATING FACTORY MOVES', 'Remember its capacity 4 and that it remains a space-area space dock with PRODUCTION 5.', [acting('local')], { optional: false }),
      effect('saar-floating-factory-i', 'saar-floating-factory-i-blockade-combat', 'SPACE_COMBAT_END', 'AFTER SPACE COMBAT', 'If this Floating Factory is blockaded, it is destroyed.', [userCheck('Check whether enemy ships blockade this Floating Factory.')], { optional: false, priority: 20 }),
      effect('saar-floating-factory-i', 'saar-floating-factory-i-blockade-production', 'PRODUCTION_START', 'BEFORE PRODUCTION', 'If this Floating Factory is blockaded, it is destroyed and cannot produce.', [acting('local'), userCheck('Check whether enemy ships blockade this Floating Factory.')], { optional: false, priority: 20 }),
    ],
  },
  {
    id: 'saar-floating-factory-ii',
    name: 'Floating Factory II',
    type: 'unitUpgrade',
    factionId: 'saar',
    rulesText: 'Move 2, Capacity 5. PRODUCTION 7. This unit is placed in the space area instead of on a planet. This unit can move and retreat as if it were a ship. If this unit is blockaded, it is destroyed.',
    source: source('technologies.csv', 'base game'),
    acquisition: { kind: 'unitUpgrade', requirement: 'Research Floating Factory II.', prerequisites: ['yellow', 'yellow'] },
    effects: [
      effect('saar-floating-factory-ii', 'saar-floating-factory-ii-move-start', 'MOVEMENT_START', 'WHEN MOVING SHIPS', 'Floating Factory II is in the space area, moves and retreats as a ship, move 2, capacity 5.', [acting('local'), userCheck('Check whether a Floating Factory II is moving or retreating.')], { optional: false }),
      effect('saar-floating-factory-ii', 'saar-floating-factory-ii-blockade-combat', 'SPACE_COMBAT_END', 'AFTER SPACE COMBAT', 'If this Floating Factory II is blockaded, it is destroyed.', [userCheck('Check whether enemy ships blockade this Floating Factory II.')], { optional: false, priority: 20 }),
      effect('saar-floating-factory-ii', 'saar-floating-factory-ii-blockade-production', 'PRODUCTION_START', 'BEFORE PRODUCTION', 'If this Floating Factory II is blockaded, it is destroyed and cannot produce.', [acting('local'), userCheck('Check whether enemy ships blockade this Floating Factory II.')], { optional: false, priority: 20 }),
    ],
  },
  {
    id: 'saar-captain-mendosa',
    name: 'Captain Mendosa',
    type: 'leader',
    factionId: 'saar',
    rulesText: 'When a player activates a system: You may exhaust this card to increase the move value of 1 of that player\'s ships to match the move value of the ship on the game board that has the highest move value.',
    source: source('faction_leaders.csv', 'pok'),
    setup: { readyState: 'ready', unlockState: 'unlocked' },
    acquisition: { kind: 'leaderUnlock', requirement: 'Always unlocked.' },
    effects: [effect('saar-captain-mendosa', 'saar-captain-mendosa-activate', 'SYSTEM_ACTIVATED', 'WHEN ANY PLAYER ACTIVATES A SYSTEM', 'Exhaust to increase the move value of 1 of that player\'s ships to match the highest move value on the board.', [acting('any'), ready], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] }, priority: 80 })],
  },
  {
    id: 'saar-rowl-sarrig',
    name: 'Rowl Sarrig',
    type: 'leader',
    factionId: 'saar',
    rulesText: 'Have 3 space docks on the game board. When you produce fighters or infantry: You may place each of those units at any of your space docks that are not blockaded.',
    source: source('faction_leaders.csv', 'pok'),
    setup: { unlockState: 'locked' },
    acquisition: { kind: 'leaderUnlock', requirement: 'Have 3 space docks on the game board.' },
    effects: [
      effect('saar-rowl-sarrig', 'saar-rowl-sarrig-production', 'UNIT_PRODUCED', 'WHEN YOU PRODUCE FIGHTERS OR INFANTRY', 'You may place each fighter or infantry at any of your non-blockaded space docks.', [acting('local'), unlocked, { description: 'Requires 3 of your space docks on the game board.', evaluability: 'automatic', predicate: { kind: 'spaceDocksOnBoardAtLeast', count: 3 } }, { description: 'Produced unit is a fighter or infantry.', evaluability: 'automatic', predicate: { kind: 'producedAny', unitTypes: ['fighter', 'infantry'] } }, userCheck('Choose any of your non-blockaded space docks; Saar Floating Factories in the space area count as space docks.')]),
      effect('saar-rowl-sarrig', 'saar-rowl-sarrig-production-start', 'PRODUCTION_START', 'WHEN PRODUCTION MAY MAKE FIGHTERS OR INFANTRY', 'If you produce fighters or infantry, Rowl Sarrig can place them at non-blockaded space docks.', [acting('local'), unlocked, { description: 'Requires 3 of your space docks on the game board.', evaluability: 'automatic', predicate: { kind: 'spaceDocksOnBoardAtLeast', count: 3 } }, userCheck('Applies if this production includes fighters or infantry.')]),
    ],
  },
  {
    id: 'saar-gurno-aggero',
    name: 'Gurno Aggero',
    type: 'leader',
    factionId: 'saar',
    rulesText: 'ACTION: Choose 1 system that is adjacent to 1 of your space docks. Destroy all other players\' infantry and fighters in that system. Then, purge this card.',
    source: source('faction_leaders.csv', 'pok'),
    setup: { unlockState: 'locked' },
    acquisition: { kind: 'leaderUnlock', requirement: 'Have 3 scored objectives.' },
    effects: [effect('saar-gurno-aggero', 'saar-gurno-aggero-action', 'COMPONENT_ACTION', 'ACTION', 'Choose a system adjacent to one of your space docks; destroy other players\' infantry and fighters there. Then purge Gurno Aggero.', [acting('local'), unlocked, notPurged, userCheck('Choose a system adjacent to one of your space docks; Floating Factories in the space area count.')], { usage: { kind: 'purge' }, priority: 50 })],
  },
  {
    id: 'saar-scavenger-zeta',
    name: 'Scavenger Zeta',
    type: 'unit',
    factionId: 'saar',
    rulesText: 'DEPLOY: After you gain control of a planet, you may spend 1 trade good to place 1 mech on that planet. SUSTAIN DAMAGE.',
    source: source('units.csv', 'pok'),
    acquisition: { kind: 'factionSetup', requirement: 'Choose The Clan of Saar with Prophecy of Kings.' },
    effects: [effect('saar-scavenger-zeta', 'saar-scavenger-zeta-deploy', 'PLANET_CONTROL_GAINED', 'AFTER YOU GAIN CONTROL OF A PLANET', 'You may spend 1 trade good to place 1 mech on that planet.', [acting('local')], { cost: ['Spend 1 trade good.'], priority: 90 })],
  },
  {
    id: 'saar-son-of-ragh',
    name: 'Son of Ragh',
    type: 'unit',
    factionId: 'saar',
    rulesText: 'SUSTAIN DAMAGE. ANTI-FIGHTER BARRAGE 6(x4).',
    source: source('units.csv', 'base game'),
    acquisition: { kind: 'factionSetup', requirement: 'Choose The Clan of Saar.' },
    effects: [
      effect('saar-son-of-ragh', 'saar-son-of-ragh-afb', 'SPACE_COMBAT_START', 'AT THE START OF SPACE COMBAT', 'Son of Ragh has ANTI-FIGHTER BARRAGE 6 (x4).', [userCheck('Requires Son of Ragh in this combat.')], { optional: false }),
      effect('saar-son-of-ragh', 'saar-son-of-ragh-sustain', 'SUSTAIN_DAMAGE', 'WHEN ASSIGNING HITS', 'Son of Ragh has SUSTAIN DAMAGE.', [userCheck('Requires Son of Ragh to be eligible to sustain damage.')], { optional: false }),
    ],
  },
  {
    id: 'saar-raghs-call',
    name: 'Ragh\'s Call',
    type: 'promissoryNote',
    factionId: 'saar',
    rulesText: 'After you commit 1 or more units to land on a planet: Remove all of the Saar player\'s ground forces from that planet and place them on a planet controlled by the Saar player. Then, return this card to the Saar player.',
    source: source('promissory_notes.csv', 'base game'),
    acquisition: { kind: 'promissory', requirement: 'Hold the Saar promissory note.' },
    effects: [effect('saar-raghs-call', 'saar-raghs-call-commit', 'COMMIT_GROUND_FORCES', 'AFTER YOU COMMIT UNITS TO LAND ON A PLANET', 'Remove Saar ground forces from that planet to a planet controlled by the Saar player, then return this card to Saar.', [acting('local'), userCheck('Requires committing units to a planet that has Saar ground forces.')], { usage: { kind: 'oncePerGame' } })],
  },
  {
    id: 'saar-deorbit-barrage',
    name: 'Deorbit Barrage',
    type: 'breakthrough',
    factionId: 'saar',
    rulesText: 'ACTION: Exhaust this card and spend any amount of resources to choose a planet up to 2 systems away from an asteroid field that contains your ships; roll a number of dice equal to the amount spent and assign 1 hit to a ground force on that planet for each roll of 4 or greater.',
    source: source('breakthroughs.csv', 'thunders edge'),
    setup: { readyState: 'ready', unlockState: 'locked' },
    acquisition: { kind: 'breakthrough', requirement: 'Unlock Saar breakthrough with blue/red synergy.', prerequisites: ['blue', 'red'] },
    effects: [effect('saar-deorbit-barrage', 'saar-deorbit-barrage-action', 'COMPONENT_ACTION', 'ACTION', 'Exhaust and spend resources to bombard a planet up to 2 systems from an asteroid field containing your ships.', [acting('local'), unlocked, ready, userCheck('Requires an eligible planet up to 2 systems away from an asteroid field that contains your ships.')], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] }, cost: ['Exhaust this card.', 'Spend any amount of resources.'] })],
  },

  { id: 'dacxive-animators', name: 'Dacxive Animators', type: 'technology', rulesText: 'After you win a ground combat, you may place 1 infantry from your reinforcements on that planet.', source: source('technologies.csv', 'base game'), acquisition: { kind: 'technology', requirement: 'Research green technology.', prerequisites: ['green'] }, effects: [effect('dacxive-animators', 'dacxive-animators-win-ground', 'GROUND_COMBAT_WON', 'AFTER YOU WIN A GROUND COMBAT', 'Place 1 infantry from reinforcements on that planet.', [acting('local')])] },
  { id: 'sarween-tools', name: 'Sarween Tools', type: 'technology', rulesText: 'When 1 or more of your units use PRODUCTION, reduce the combined cost of the produced units by 1.', source: source('technologies.csv', 'base game'), acquisition: { kind: 'technology', requirement: 'Research yellow technology.', prerequisites: [] }, effects: [effect('sarween-tools', 'sarween-tools-production', 'PRODUCTION_START', 'WHEN 1 OR MORE OF YOUR UNITS USE PRODUCTION', 'Reduce the combined cost of produced units by 1.', [acting('local')])] },
  { id: 'gravity-drive', name: 'Gravity Drive', type: 'technology', rulesText: 'After you activate a system, apply +1 to the move value of 1 of your ships during this tactical action.', source: source('technologies.csv', 'base game'), acquisition: { kind: 'technology', requirement: 'Research blue technology.', prerequisites: ['blue'] }, effects: [effect('gravity-drive', 'gravity-drive-activate', 'SYSTEM_ACTIVATED', 'AFTER YOU ACTIVATE A SYSTEM', 'Apply +1 to the move value of 1 of your ships during this tactical action.', [acting('local')])] },
  { id: 'antimass-deflectors', name: 'Antimass Deflectors', type: 'technology', rulesText: 'Your ships can move into and through asteroid fields. When other players\' units use SPACE CANNON against your units, apply -1 to the result of each die roll.', source: source('technologies.csv', 'base game'), acquisition: { kind: 'technology', requirement: 'Research blue technology.', prerequisites: [] }, effects: [effect('antimass-deflectors', 'antimass-move', 'MOVEMENT_START', 'WHEN MOVING THROUGH ASTEROID FIELDS', 'Your ships can move into and through asteroid fields.', [acting('local'), info('Only matters when asteroid fields are involved.')], { optional: false }), effect('antimass-deflectors', 'antimass-space-cannon', 'SPACE_CANNON_OFFENSE', 'WHEN OTHER PLAYERS USE SPACE CANNON AGAINST YOUR UNITS', 'Apply -1 to each die roll.', [userCheck('Requires another player using SPACE CANNON against your units.')], { optional: false })] },
  { id: 'plasma-scoring', name: 'Plasma Scoring', type: 'technology', rulesText: 'When 1 or more of your units use BOMBARDMENT or SPACE CANNON, 1 of those units may roll 1 additional die.', source: source('technologies.csv', 'base game'), acquisition: { kind: 'technology', requirement: 'Research red technology.', prerequisites: [] }, effects: [effect('plasma-scoring', 'plasma-bombardment', 'BOMBARDMENT', 'WHEN YOUR UNITS USE BOMBARDMENT', 'One of those units may roll 1 additional die.', [acting('local')]), effect('plasma-scoring', 'plasma-space-cannon', 'SPACE_CANNON_OFFENSE', 'WHEN YOUR UNITS USE SPACE CANNON', 'One of those units may roll 1 additional die.', [acting('local')])] },
  { id: 'magen-defense-grid', name: 'Magen Defense Grid', type: 'technology', rulesText: 'You may exhaust this card at the start of a round of ground combat on a planet that contains 1 or more of your units that have PLANETARY SHIELD; your opponent cannot make combat rolls this combat round.', source: source('technologies.csv', 'base game'), setup: { readyState: 'ready' }, acquisition: { kind: 'technology', requirement: 'Research red technology.', prerequisites: ['red'] }, effects: [effect('magen-defense-grid', 'magen-ground-round', 'GROUND_COMBAT_ROUND_START', 'AT THE START OF A GROUND COMBAT ROUND', 'Exhaust to prevent your opponent from making combat rolls this round.', [ready, userCheck('Requires the planet to contain 1 or more of your units with PLANETARY SHIELD.')], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] } })] },
  { id: 'duranium-armor', name: 'Duranium Armor', type: 'technology', rulesText: 'During each combat round, after you assign hits to your units, repair 1 of your damaged units that did not use SUSTAIN DAMAGE during this combat round.', source: source('technologies.csv', 'base game'), acquisition: { kind: 'technology', requirement: 'Research red technology.', prerequisites: ['red', 'red'] }, effects: [effect('duranium-armor', 'duranium-hits', 'HITS_ASSIGNED', 'AFTER YOU ASSIGN HITS EACH COMBAT ROUND', 'Repair 1 damaged unit that did not use SUSTAIN DAMAGE during this combat round.', [userCheck('Requires a damaged unit that did not sustain this combat round.')])] },
  { id: 'biostims', name: 'Biostims', type: 'technology', rulesText: 'You may exhaust this card at the end of your turn to ready 1 of your planets that has a technology specialty or 1 of your other technologies.', source: source('technologies.csv', 'pok'), setup: { readyState: 'ready' }, acquisition: { kind: 'technology', requirement: 'Research green technology.', prerequisites: ['green'] }, effects: [effect('biostims', 'biostims-end-turn', 'TURN_END', 'AT THE END OF YOUR TURN', 'Exhaust to ready 1 technology specialty planet or 1 of your other technologies.', [acting('local'), ready], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] } })] },
  { id: 'predictive-intelligence', name: 'Predictive Intelligence', type: 'technology', rulesText: 'At the end of your turn, you may exhaust this card to redistribute your command tokens. When you cast votes during the agenda phase, you may cast 3 additional votes; if you do, and the outcome you voted for is not resolved, exhaust this card.', source: source('technologies.csv', 'pok'), setup: { readyState: 'ready' }, acquisition: { kind: 'technology', requirement: 'Research yellow technology.', prerequisites: ['yellow'] }, effects: [effect('predictive-intelligence', 'predictive-end-turn', 'TURN_END', 'AT THE END OF YOUR TURN', 'Exhaust to redistribute your command tokens.', [acting('local'), ready], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] } }), effect('predictive-intelligence', 'predictive-votes', 'VOTE_CAST', 'WHEN YOU CAST VOTES', 'You may cast 3 additional votes; exhaust if that outcome is not resolved.', [acting('local'), ready], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] } })] },
  { id: 'scanlink-drone-network', name: 'Scanlink Drone Network', type: 'technology', rulesText: 'When you activate a system, you may explore 1 planet in that system which contains 1 or more of your units.', source: source('technologies.csv', 'pok'), acquisition: { kind: 'technology', requirement: 'Research yellow technology.', prerequisites: [] }, effects: [effect('scanlink-drone-network', 'scanlink-activate', 'SYSTEM_ACTIVATED', 'WHEN YOU ACTIVATE A SYSTEM', 'Explore 1 planet in that system that contains 1 or more of your units.', [acting('local'), userCheck('Requires a planet in the activated system containing 1 or more of your units.')])] },
  { id: 'dark-energy-tap', name: 'Dark Energy Tap', type: 'technology', rulesText: 'After you perform a tactical action in a system that contains a frontier token, if you have 1 or more ships in that system, explore that token. Your ships can retreat into adjacent systems that do not contain other players\' units, even if you do not have units or control planets in that system.', source: source('technologies.csv', 'pok'), acquisition: { kind: 'technology', requirement: 'Research blue technology.', prerequisites: [] }, effects: [effect('dark-energy-tap', 'det-frontier', 'TACTICAL_ACTION_END', 'AFTER A TACTICAL ACTION IN A SYSTEM WITH A FRONTIER TOKEN', 'If you have 1 or more ships there, explore the frontier token.', [acting('local'), userCheck('Requires a frontier token and at least 1 of your ships in the system.')]), effect('dark-energy-tap', 'det-retreat', 'RETREAT_DECLARED', 'WHEN YOUR SHIPS RETREAT', 'Your ships can retreat into adjacent systems without your units or planets if they contain no other players\' units.', [acting('local')])] },
  { id: 'psychoarchaeology', name: 'Psychoarchaeology', type: 'technology', rulesText: 'You can use technology specialties on planets you control without exhausting them, even if those planets are exhausted. During the action phase, you can exhaust planets you control that have technology specialties to gain 1 trade good.', source: source('technologies.csv', 'pok'), acquisition: { kind: 'technology', requirement: 'Research green technology.', prerequisites: [] }, effects: [effect('psychoarchaeology', 'psycho-research', 'RESEARCH_START', 'WHEN USING TECHNOLOGY SPECIALTIES', 'You can use technology specialties without exhausting their planets, even if those planets are exhausted.', [info('Applies only when a technology specialty is being used.')], { optional: false }), effect('psychoarchaeology', 'psycho-tg', 'ACTION_START', 'DURING THE ACTION PHASE', 'Exhaust technology-specialty planets you control to gain 1 trade good each.', [phase('action'), userCheck('Requires technology-specialty planets you control.')])] },

  { id: 'arborec-mitosis', name: 'Mitosis', type: 'factionAbility', factionId: 'arborec', rulesText: 'Your space docks cannot produce infantry. At the start of the status phase, place 1 infantry from your reinforcements on any planet you control.', source: source('faction_abilities.csv', 'base game'), acquisition: { kind: 'factionSetup', requirement: 'Choose The Arborec.' }, effects: [effect('arborec-mitosis', 'arborec-mitosis-status', 'STATUS_PHASE_START', 'AT THE START OF THE STATUS PHASE', 'Place 1 infantry on any planet you control.', [userCheck('Choose any planet you control.')]), effect('arborec-mitosis', 'arborec-mitosis-production', 'PRODUCTION_START', 'WHEN YOUR SPACE DOCKS PRODUCE', 'Your space docks cannot produce infantry.', [info('Restriction for Arborec space docks.')], { optional: false })] },
  { id: 'arborec-bioplasmosis', name: 'Bioplasmosis', type: 'technology', factionId: 'arborec', rulesText: 'At the end of the status phase, you may remove any number of infantry from planets you control and place them on 1 or more planets you control in the same or adjacent systems.', source: source('technologies.csv', 'base game'), acquisition: { kind: 'technology', requirement: 'Research Arborec faction technology.', prerequisites: ['green', 'green'] }, effects: [effect('arborec-bioplasmosis', 'arborec-bioplasmosis-status', 'STATUS_PHASE_END', 'AT THE END OF THE STATUS PHASE', 'Move infantry among planets you control in the same or adjacent systems.', [userCheck('Requires infantry on planets you control.')])] },
  { id: 'arborec-letani-ospha', name: 'Letani Ospha', type: 'leader', factionId: 'arborec', rulesText: 'ACTION: Exhaust this card and choose a player\'s non-fighter ship: that player may replace that ship with one from their reinforcements that costs up to 2 more than the replaced ship.', source: source('faction_leaders.csv', 'pok'), setup: { readyState: 'ready', unlockState: 'unlocked' }, acquisition: { kind: 'leaderUnlock', requirement: 'Always unlocked.' }, effects: [effect('arborec-letani-ospha', 'arborec-letani-ospha-action', 'COMPONENT_ACTION', 'ACTION', 'Exhaust to let a player replace a non-fighter ship with one costing up to 2 more.', [ready], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] } })] },
  { id: 'arborec-dirzuga-rophal', name: 'Dirzuga Rophal', type: 'leader', factionId: 'arborec', rulesText: 'Have 12 ground forces on planets you control. After another player activates a system that contains 1 or more of your units that have PRODUCTION: You may produce 1 unit in that system.', source: source('faction_leaders.csv', 'pok'), setup: { unlockState: 'locked' }, acquisition: { kind: 'leaderUnlock', requirement: 'Have 12 ground forces on planets you control.' }, effects: [effect('arborec-dirzuga-rophal', 'arborec-dirzuga-activate', 'SYSTEM_ACTIVATED', 'AFTER ANOTHER PLAYER ACTIVATES YOUR PRODUCTION SYSTEM', 'Produce 1 unit in that system.', [acting('another'), unlocked, userCheck('Requires 1 or more of your units that have PRODUCTION in that system.')])] },
  { id: 'arborec-letani-miasmiala', name: 'Letani Miasmiala', type: 'leader', factionId: 'arborec', rulesText: 'ACTION: Produce any number of units in any number of systems that contain 1 or more of your ground forces. Then, purge this card.', source: source('faction_leaders.csv', 'pok'), setup: { unlockState: 'locked' }, acquisition: { kind: 'leaderUnlock', requirement: 'Have 3 scored objectives.' }, effects: [effect('arborec-letani-miasmiala', 'arborec-letani-miasmiala-action', 'COMPONENT_ACTION', 'ACTION', 'Produce in systems containing your ground forces, then purge.', [acting('local'), unlocked, notPurged], { usage: { kind: 'purge' } })] },
  { id: 'arborec-psychospore', name: 'Psychospore', type: 'breakthrough', factionId: 'arborec', rulesText: 'ACTION: Exhaust this card to remove a command token from a system that contains 1 or more of your infantry and return it to your reinforcements. Then, place 1 infantry in that system.', source: source('breakthroughs.csv', 'thunders edge'), setup: { readyState: 'ready', unlockState: 'locked' }, acquisition: { kind: 'breakthrough', requirement: 'Unlock Arborec breakthrough.', prerequisites: ['green', 'red'] }, effects: [effect('arborec-psychospore', 'arborec-psychospore-action', 'COMPONENT_ACTION', 'ACTION', 'Exhaust to remove a command token from a system with your infantry, then place 1 infantry there.', [ready, unlocked, userCheck('Requires a system containing your infantry and a command token.')], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] } })] },

  { id: 'hacan-guild-ships', name: 'Guild Ships', type: 'factionAbility', factionId: 'hacan', rulesText: 'You can negotiate transactions with players who are not your neighbor.', source: source('faction_abilities.csv', 'base game'), acquisition: { kind: 'factionSetup', requirement: 'Choose The Emirates of Hacan.' }, effects: [effect('hacan-guild-ships', 'hacan-guild-ships-transaction', 'TRANSACTION_START', 'WHEN NEGOTIATING TRANSACTIONS', 'You can negotiate transactions with players who are not your neighbor.', [], { optional: false })] },
  { id: 'hacan-arbiters', name: 'Arbiters', type: 'factionAbility', factionId: 'hacan', rulesText: 'When you are negotiating a transaction, action cards can be exchanged as part of that transaction.', source: source('faction_abilities.csv', 'base game'), acquisition: { kind: 'factionSetup', requirement: 'Choose The Emirates of Hacan.' }, effects: [effect('hacan-arbiters', 'hacan-arbiters-transaction', 'TRANSACTION_START', 'WHEN NEGOTIATING TRANSACTIONS', 'Action cards can be exchanged as part of the transaction.', [], { optional: false })] },
  { id: 'hacan-masters-of-trade', name: 'Masters of Trade', type: 'factionAbility', factionId: 'hacan', rulesText: 'You do not have to spend a command token to resolve the secondary ability of the Trade strategy card.', source: source('faction_abilities.csv', 'base game'), acquisition: { kind: 'factionSetup', requirement: 'Choose The Emirates of Hacan.' }, effects: [effect('hacan-masters-of-trade', 'hacan-masters-trade-secondary', 'STRATEGY_CARD_SECONDARY_START', 'WHEN RESOLVING TRADE SECONDARY', 'Do not spend a command token to resolve the Trade secondary.', [info('Only applies to the Trade strategy card secondary.')], { optional: false })] },
  { id: 'hacan-production-biomes', name: 'Production Biomes', type: 'technology', factionId: 'hacan', rulesText: 'ACTION: Exhaust this card and spend 1 token from your strategy pool to gain 4 trade goods and choose 1 other player; that player gains 2 trade goods.', source: source('technologies.csv', 'base game'), setup: { readyState: 'ready' }, acquisition: { kind: 'technology', requirement: 'Research Hacan faction technology.', prerequisites: ['green', 'green'] }, effects: [effect('hacan-production-biomes', 'hacan-production-biomes-action', 'COMPONENT_ACTION', 'ACTION', 'Exhaust and spend 1 strategy token to gain 4 trade goods; another player gains 2.', [ready], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] }, cost: ['Spend 1 token from your strategy pool.'] })] },
  { id: 'hacan-quantum-datahub-node', name: 'Quantum Datahub Node', type: 'technology', factionId: 'hacan', rulesText: 'At the end of the strategy phase, you may spend 1 token from your strategy pool and give another player 3 of your trade goods. If you do, give 1 of your strategy cards to that player and take 1 of their strategy cards.', source: source('technologies.csv', 'base game'), acquisition: { kind: 'technology', requirement: 'Research Hacan faction technology.', prerequisites: ['yellow', 'yellow', 'yellow'] }, effects: [effect('hacan-quantum-datahub-node', 'hacan-qdn-strategy-end', 'STRATEGY_PHASE_END', 'AT THE END OF THE STRATEGY PHASE', 'Spend 1 strategy token and give 3 trade goods to swap a strategy card with another player.', [userCheck('Requires strategy cards and 3 trade goods.')])] },
  { id: 'hacan-carth', name: 'Carth of Golden Sands', type: 'leader', factionId: 'hacan', rulesText: 'During the action phase: You may exhaust this card to gain 2 commodities or replenish another player\'s commodities.', source: source('faction_leaders.csv', 'pok'), setup: { readyState: 'ready', unlockState: 'unlocked' }, acquisition: { kind: 'leaderUnlock', requirement: 'Always unlocked.' }, effects: [effect('hacan-carth', 'hacan-carth-action-phase', 'ACTION_START', 'DURING THE ACTION PHASE', 'Exhaust to gain 2 commodities or replenish another player\'s commodities.', [phase('action'), ready], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] } })] },
  { id: 'hacan-gila', name: 'Gila the Silvertongue', type: 'leader', factionId: 'hacan', rulesText: 'Have 10 trade goods. When you cast votes: You may spend any number of trade goods: cast 2 additional votes for each trade good spent.', source: source('faction_leaders.csv', 'pok'), setup: { unlockState: 'locked' }, acquisition: { kind: 'leaderUnlock', requirement: 'Have 10 trade goods.' }, effects: [effect('hacan-gila', 'hacan-gila-votes', 'VOTE_CAST', 'WHEN YOU CAST VOTES', 'Spend trade goods for 2 additional votes each.', [acting('local'), unlocked])] },
  { id: 'hacan-harrugh', name: 'Harrugh Gefhara', type: 'leader', factionId: 'hacan', rulesText: 'When 1 or more of your units use PRODUCTION: You may reduce the cost of each of your units to 0 during this use of PRODUCTION. If you do, purge this card.', source: source('faction_leaders.csv', 'pok'), setup: { unlockState: 'locked' }, acquisition: { kind: 'leaderUnlock', requirement: 'Have 3 scored objectives.' }, effects: [effect('hacan-harrugh', 'hacan-harrugh-production', 'PRODUCTION_START', 'WHEN YOUR UNITS USE PRODUCTION', 'Reduce each unit cost to 0 for this PRODUCTION, then purge.', [unlocked, notPurged], { usage: { kind: 'purge' } })] },
  { id: 'hacan-auto-factories', name: 'Auto-Factories', type: 'breakthrough', factionId: 'hacan', rulesText: 'When you produce 3 or more non-fighter ships, place 1 command token from your reinforcements into your fleet pool.', source: source('breakthroughs.csv', 'thunders edge'), setup: { unlockState: 'locked' }, acquisition: { kind: 'breakthrough', requirement: 'Unlock Hacan breakthrough.', prerequisites: ['yellow', 'red'] }, effects: [effect('hacan-auto-factories', 'hacan-auto-factories-produced', 'UNIT_PRODUCED', 'WHEN YOU PRODUCE 3 OR MORE NON-FIGHTER SHIPS', 'Place 1 command token into your fleet pool.', [unlocked, userCheck('Requires producing 3 or more non-fighter ships.')])] },

  { id: 'sol-orbital-drop', name: 'Orbital Drop', type: 'factionAbility', factionId: 'sol', rulesText: 'ACTION: Spend 1 token from your strategy pool to place 2 infantry from your reinforcements on 1 planet you control.', source: source('faction_abilities.csv', 'base game'), acquisition: { kind: 'factionSetup', requirement: 'Choose The Federation of Sol.' }, effects: [effect('sol-orbital-drop', 'sol-orbital-drop-action', 'COMPONENT_ACTION', 'ACTION', 'Spend 1 strategy token to place 2 infantry on 1 planet you control.', [acting('local')], { cost: ['Spend 1 token from your strategy pool.'] })] },
  { id: 'sol-versatile', name: 'Versatile', type: 'factionAbility', factionId: 'sol', rulesText: 'When you gain command tokens during the status phase, gain 1 additional command token.', source: source('faction_abilities.csv', 'base game'), acquisition: { kind: 'factionSetup', requirement: 'Choose The Federation of Sol.' }, effects: [effect('sol-versatile', 'sol-versatile-status', 'COMMAND_TOKENS_GAINED', 'WHEN YOU GAIN COMMAND TOKENS DURING STATUS', 'Gain 1 additional command token.', [phase('status')])] },
  { id: 'sol-advanced-carrier-ii', name: 'Advanced Carrier II', type: 'unitUpgrade', factionId: 'sol', rulesText: 'Cost 3, Combat 9, Move 2, Capacity 8. SUSTAIN DAMAGE', source: source('technologies.csv', 'base game'), acquisition: { kind: 'unitUpgrade', requirement: 'Research Advanced Carrier II.', prerequisites: ['blue', 'blue'] }, effects: [effect('sol-advanced-carrier-ii', 'sol-advanced-carrier-sustain', 'SUSTAIN_DAMAGE', 'WHEN ASSIGNING HITS', 'Advanced Carrier II has SUSTAIN DAMAGE.', [userCheck('Requires an eligible Advanced Carrier II.')], { optional: false })] },
  { id: 'sol-evelyn', name: 'Evelyn DeLouis', type: 'leader', factionId: 'sol', rulesText: 'At the start of a ground combat round: You may exhaust this card to choose 1 ground force in the active system: that ground force rolls 1 additional die during this combat round.', source: source('faction_leaders.csv', 'pok'), setup: { readyState: 'ready', unlockState: 'unlocked' }, acquisition: { kind: 'leaderUnlock', requirement: 'Always unlocked.' }, effects: [effect('sol-evelyn', 'sol-evelyn-ground', 'GROUND_COMBAT_ROUND_START', 'AT THE START OF A GROUND COMBAT ROUND', 'Exhaust to choose a ground force to roll 1 additional die this round.', [ready], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] } })] },
  { id: 'sol-claire', name: 'Claire Gibson', type: 'leader', factionId: 'sol', rulesText: 'Control planets that have a combined total of at least 12 resources. At the start of a ground combat on a planet you control: You may place 1 infantry from your reinforcements on that planet.', source: source('faction_leaders.csv', 'pok'), setup: { unlockState: 'locked' }, acquisition: { kind: 'leaderUnlock', requirement: 'Control planets with combined 12 resources.' }, effects: [effect('sol-claire', 'sol-claire-ground', 'GROUND_COMBAT_START', 'AT THE START OF GROUND COMBAT ON A PLANET YOU CONTROL', 'Place 1 infantry on that planet.', [unlocked, userCheck('Requires ground combat on a planet you control.')])] },
  { id: 'sol-jace', name: 'Jace X', type: 'leader', factionId: 'sol', rulesText: 'ACTION: Remove each of your command tokens from the game board and return them to your reinforcements. Then, purge this card.', source: source('faction_leaders.csv', 'pok'), setup: { unlockState: 'locked' }, acquisition: { kind: 'leaderUnlock', requirement: 'Have 3 scored objectives.' }, effects: [effect('sol-jace', 'sol-jace-action', 'COMPONENT_ACTION', 'ACTION', 'Remove your command tokens from the game board, then purge.', [unlocked, notPurged], { usage: { kind: 'purge' } })] },
  { id: 'sol-bellum-gloriosum', name: 'Bellum Gloriosum', type: 'breakthrough', factionId: 'sol', rulesText: 'When you produce a ship that has capacity, you may also produce any combination of ground forces or fighters up to that ship\'s capacity; they do not count against your PRODUCTION limit.', source: source('breakthroughs.csv', 'thunders edge'), setup: { unlockState: 'locked' }, acquisition: { kind: 'breakthrough', requirement: 'Unlock Sol breakthrough.', prerequisites: ['green', 'yellow'] }, effects: [effect('sol-bellum-gloriosum', 'sol-bellum-produced', 'UNIT_PRODUCED', 'WHEN YOU PRODUCE A SHIP WITH CAPACITY', 'Produce ground forces or fighters up to that ship\'s capacity without counting against PRODUCTION.', [unlocked, userCheck('Requires producing a ship with capacity.')])] },

  { id: 'xxcha-peace-accords', name: 'Peace Accords', type: 'factionAbility', factionId: 'xxcha', rulesText: 'After you resolve the primary or secondary ability of the "Diplomacy" strategy card, you may gain control of 1 planet other than Mecatol Rex that does not contain any units and is in a system that is adjacent to a planet you control.', source: source('faction_abilities.csv', 'base game'), acquisition: { kind: 'factionSetup', requirement: 'Choose The Xxcha Kingdom.' }, effects: [effect('xxcha-peace-accords', 'xxcha-peace-primary', 'STRATEGY_CARD_PRIMARY_END', 'AFTER DIPLOMACY PRIMARY OR SECONDARY', 'Gain control of an eligible adjacent empty planet other than Mecatol Rex.', [userCheck('Requires resolving Diplomacy and an eligible planet.')]), effect('xxcha-peace-accords', 'xxcha-peace-secondary', 'STRATEGY_CARD_SECONDARY_END', 'AFTER DIPLOMACY PRIMARY OR SECONDARY', 'Gain control of an eligible adjacent empty planet other than Mecatol Rex.', [userCheck('Requires resolving Diplomacy and an eligible planet.')])] },
  { id: 'xxcha-quash', name: 'Quash', type: 'factionAbility', factionId: 'xxcha', rulesText: 'When an agenda is revealed, you may spend 1 token from your strategy pool to discard that agenda and reveal 1 agenda from the top of the deck. Players vote on this agenda instead.', source: source('faction_abilities.csv', 'base game'), acquisition: { kind: 'factionSetup', requirement: 'Choose The Xxcha Kingdom.' }, effects: [effect('xxcha-quash', 'xxcha-quash-agenda', 'AGENDA_REVEALED', 'WHEN AN AGENDA IS REVEALED', 'Spend 1 strategy token to discard and replace the agenda.', [], { cost: ['Spend 1 token from your strategy pool.'] })] },
  { id: 'xxcha-instinct-training', name: 'Instinct Training', type: 'technology', factionId: 'xxcha', rulesText: 'You may exhaust this card and spend 1 token from your strategy pool when another player plays an action card; cancel that action card.', source: source('technologies.csv', 'base game'), setup: { readyState: 'ready' }, acquisition: { kind: 'technology', requirement: 'Research Xxcha faction technology.', prerequisites: ['green'] }, effects: [effect('xxcha-instinct-training', 'xxcha-instinct-action-card', 'ACTION_START', 'WHEN ANOTHER PLAYER PLAYS AN ACTION CARD', 'Exhaust and spend 1 strategy token to cancel that action card.', [acting('another'), ready, userCheck('Requires another player playing an action card.')], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] }, cost: ['Spend 1 token from your strategy pool.'] })] },
  { id: 'xxcha-nullification-field', name: 'Nullification Field', type: 'technology', factionId: 'xxcha', rulesText: 'After another player activates a system that contains 1 or more of your ships, you may exhaust this card and spend 1 token from your strategy pool; immediately end that player\'s turn.', source: source('technologies.csv', 'base game'), setup: { readyState: 'ready' }, acquisition: { kind: 'technology', requirement: 'Research Xxcha faction technology.', prerequisites: ['yellow', 'yellow'] }, effects: [effect('xxcha-nullification-field', 'xxcha-nullification-activate', 'SYSTEM_ACTIVATED', 'AFTER ANOTHER PLAYER ACTIVATES A SYSTEM WITH YOUR SHIPS', 'Exhaust and spend 1 strategy token to end that player\'s turn.', [acting('another'), ready, userCheck('Requires the activated system to contain 1 or more of your ships.')], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] }, cost: ['Spend 1 token from your strategy pool.'] })] },
  { id: 'xxcha-ggrocuto', name: 'Ggrocuto Rinn', type: 'leader', factionId: 'xxcha', rulesText: 'ACTION: Exhaust this card to ready any planet; if that planet is in a system that is adjacent to a planet you control, you may remove 1 infantry from that planet and return it to its reinforcements.', source: source('faction_leaders.csv', 'pok'), setup: { readyState: 'ready', unlockState: 'unlocked' }, acquisition: { kind: 'leaderUnlock', requirement: 'Always unlocked.' }, effects: [effect('xxcha-ggrocuto', 'xxcha-ggrocuto-action', 'COMPONENT_ACTION', 'ACTION', 'Exhaust to ready any planet and possibly remove 1 infantry from it.', [ready], { usage: { kind: 'exhaust', resetOn: ['COMPONENTS_READIED'] } })] },
  { id: 'xxcha-elder-qanoj', name: 'Elder Qanoj', type: 'leader', factionId: 'xxcha', rulesText: 'Control planets that have a combined total of at least 12 influence. When you vote: Each planet you exhaust to cast votes provides 1 additional vote. Game effects cannot prevent you from voting on an agenda.', source: source('faction_leaders.csv', 'pok'), setup: { unlockState: 'locked' }, acquisition: { kind: 'leaderUnlock', requirement: 'Control planets with combined 12 influence.' }, effects: [effect('xxcha-elder-qanoj', 'xxcha-qanoj-vote', 'VOTE_CAST', 'WHEN YOU VOTE', 'Each planet exhausted for votes provides 1 additional vote; game effects cannot prevent you voting.', [unlocked])] },
  { id: 'xxcha-xxekir', name: 'Xxekir Grom', type: 'leader', factionId: 'xxcha', rulesText: 'ACTION: You may discard 1 law from play. Look at the top 5 cards of the agenda deck. Choose 2 to reveal, and resolve each as if you had cast 1 vote for an outcome of your choice; discard the rest. Other players cannot resolve abilities during this action. Then, purge this card.', source: source('faction_leaders.csv', 'pok'), setup: { unlockState: 'locked' }, acquisition: { kind: 'leaderUnlock', requirement: 'Have 3 scored objectives.' }, effects: [effect('xxcha-xxekir', 'xxcha-xxekir-action', 'COMPONENT_ACTION', 'ACTION', 'Resolve the Council\'s Heart agenda action, then purge.', [unlocked, notPurged], { usage: { kind: 'purge' } })] },
  { id: 'xxcha-archons-gift', name: 'Archon\'s Gift', type: 'breakthrough', factionId: 'xxcha', rulesText: 'You can spend influence as if it were resources. You can spend resources as if it were influence.', source: source('breakthroughs.csv', 'thunders edge'), setup: { unlockState: 'locked' }, acquisition: { kind: 'breakthrough', requirement: 'Unlock Xxcha breakthrough.', prerequisites: ['green', 'yellow'] }, effects: [effect('xxcha-archons-gift', 'xxcha-archons-spend', 'ACTION_START', 'WHEN SPENDING RESOURCES OR INFLUENCE', 'You can spend influence as resources and resources as influence.', [unlocked], { optional: false })] },
]

export function getComponentDefinition(componentId: string): ComponentDefinition | undefined {
  return COMPONENT_DEFINITIONS.find((component) => component.id === componentId)
}

export function getEffectsForEvent(event: GameEventType): EffectDefinition[] {
  return COMPONENT_DEFINITIONS.flatMap((component) => component.effects).filter((effectDefinition) => effectDefinition.trigger === event)
}

export function getFactionSetupComponentInstances(factionId: string): ComponentInstance[] {
  return COMPONENT_DEFINITIONS
    .filter((component) => component.factionId === factionId && ['factionAbility', 'leader', 'unit', 'breakthrough'].includes(component.type))
    .map((component) => ({ componentId: component.id, owned: true, provenance: 'setup' as const, ...component.setup }))
}

export function getComponentOwner(session: GameSession, componentId: string): PlayerState | undefined {
  return session.players.find((player) => player.components.some((component) => component.componentId === componentId && component.owned) || player.technologyIds.includes(componentId))
}

export type { ComponentInstance, GameSession, PlayerState, ReadyState, UnlockState, UsageState }
