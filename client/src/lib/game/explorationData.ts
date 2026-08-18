import type { ExplorationTrait } from '../session/types'

export type ExplorationTag =
  | 'fragment'
  | 'attachment'
  | 'tech-skip'
  | 'commodity'
  | 'trade-good'
  | 'command-token'
  | 'ready-planet'
  | 'unit-production'
  | 'infantry'
  | 'mech'
  | 'wormhole'
  | 'mech-payoff'
  | 'action-card'
  | 'secret-objective'
  | 'relic'
  | 'frontier-token'
  | 'planet'

export interface ExplorationCard {
  id: string
  name: string
  trait: ExplorationTrait
  quantity: number
  effect: string
  version: string
  tags: ExplorationTag[]
}

export interface ExplorationDeck {
  trait: ExplorationTrait
  cards: ExplorationCard[]
}

export interface ExplorationOutcomeDefinition {
  id: string
  label: string
  tags: ExplorationTag[]
}

function idFor(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019\u02bc'`]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function card(
  name: string,
  trait: ExplorationTrait,
  quantity: number,
  effect: string,
  version: string,
  tags: ExplorationTag[],
): ExplorationCard {
  return {
    id: `${trait}:${idFor(name)}`,
    name,
    trait,
    quantity,
    effect,
    version,
    tags,
  }
}

export const CULTURAL_EXPLORATION_CARDS: ExplorationCard[] = [
  card(
    'Demilitarized Zone',
    'cultural',
    1,
    "Return all structures on this planet to your reinforcements. Then, return all ground forces on this planet to the space area. Attach: Units cannot be committed to, produced on or placed on this planet. During the agenda phase, this planet's planet card can be traded as part of a transaction.",
    'pok',
    ['attachment'],
  ),
  card(
    'Dyson Sphere',
    'cultural',
    1,
    "Attach: This planet's resource value is increased by 2 and its influence value is increased by 1.",
    'pok',
    ['attachment'],
  ),
  card(
    'Freelancers',
    'cultural',
    3,
    'You may produce 1 unit in this system; you may spend influence as if it were resources to produce this unit.',
    'pok',
    ['unit-production'],
  ),
  card('Gamma Wormhole', 'cultural', 1, 'Place a gamma wormhole token in this system. Then, purge this card.', 'pok', [
    'wormhole',
  ]),
  card('Mercenary Outfit', 'cultural', 3, 'You may place 1 infantry from your reinforcements on this planet.', 'pok', [
    'infantry',
    'unit-production',
  ]),
  card('Paradise World', 'cultural', 1, "Attach: This planet's influence value is increased by 2.", 'pok', [
    'attachment',
  ]),
  card(
    'Tomb of Emphidia',
    'cultural',
    1,
    "Attach: This planet's influence value is increased by 1. If the player who has the Crown of Emphidia relic has control of this planet, they can use that relic to gain 1 victory point.",
    'pok',
    ['attachment'],
  ),
  card('Cultural Relic Fragment', 'cultural', 9, 'Action: Purge 3 cultural relic fragments to gain 1 relic.', 'pok', [
    'fragment',
  ]),
]

export const HAZARDOUS_EXPLORATION_CARDS: ExplorationCard[] = [
  card(
    'Core Mine',
    'hazardous',
    3,
    'If you have at least 1 mech on this planet, or if you remove 1 infantry from this planet, gain 1 trade good.',
    'pok',
    ['trade-good', 'infantry', 'mech-payoff'],
  ),
  card(
    'Expedition',
    'hazardous',
    3,
    'If you have at least 1 mech on this planet or if you remove 1 infantry from this planet, ready this planet.',
    'pok',
    ['ready-planet', 'infantry', 'mech-payoff'],
  ),
  card(
    'Lazax Survivors',
    'hazardous',
    1,
    "Attach: This planet's resource value is increased by 1 and its influence value is increased by 2.",
    'pok',
    ['attachment'],
  ),
  card('Mining World', 'hazardous', 1, "Attach: This planet's resource value is increased by 2.", 'pok', ['attachment']),
  card('Rich World', 'hazardous', 1, "Attach: This planet's resource value is increased by 1.", 'pok', ['attachment']),
  card(
    'Volatile Fuel Source',
    'hazardous',
    3,
    'If you have at least 1 mech on this planet, or if you remove 1 infantry from this planet, gain 1 command token.',
    'pok',
    ['command-token', 'infantry', 'mech-payoff'],
  ),
  card(
    'Warfare Research Facility',
    'hazardous',
    1,
    "Attach: This planet has a red technology specialty; if this planet already has a technology specialty, this planet's resource and influence values are each increased by 1 instead.",
    'pok',
    ['attachment', 'tech-skip'],
  ),
  card('Hazardous Relic Fragment', 'hazardous', 7, 'Action: Purge 3 hazardous relic fragments to gain 1 relic.', 'pok', [
    'fragment',
  ]),
]

export const INDUSTRIAL_EXPLORATION_CARDS: ExplorationCard[] = [
  card(
    'Abandoned Warehouses',
    'industrial',
    4,
    'You may gain 2 commodities, or you may convert up to 2 of your commodities to trade goods.',
    'pok',
    ['commodity', 'trade-good'],
  ),
  card(
    'Biotic Research Facility',
    'industrial',
    1,
    "Attach: This planet has a green technology specialty; if this planet already has a technology specialty, this planet's resource and influence values are each increased by 1 instead.",
    'pok',
    ['attachment', 'tech-skip'],
  ),
  card(
    'Cybernetic Research Facility',
    'industrial',
    1,
    "Attach: This planet has a yellow technology specialty; if this planet already has a technology specialty, this planet's resource and influence values are each increased by 1 instead.",
    'pok',
    ['attachment', 'tech-skip'],
  ),
  card(
    'Functioning Base',
    'industrial',
    4,
    'You may gain 1 commodity, or you may spend 1 trade good or 1 commodity to draw 1 action card.',
    'pok',
    ['commodity', 'trade-good', 'action-card'],
  ),
  card(
    'Local Fabricators',
    'industrial',
    4,
    'You may gain 1 commodity, or you may spend 1 trade good or 1 commodity to place 1 mech from your reinforcements on this planet.',
    'pok',
    ['commodity', 'mech'],
  ),
  card(
    'Propulsion Research Facility',
    'industrial',
    1,
    "Attach: This planet has a blue technology specialty; if this planet already has a technology specialty, this planet's resource and influence values are each increased by 1 instead.",
    'pok',
    ['attachment', 'tech-skip'],
  ),
  card('Industrial Relic Fragment', 'industrial', 5, 'Action: Purge 3 industrial relic fragments to gain 1 relic.', 'pok', [
    'fragment',
  ]),
]

export const FRONTIER_EXPLORATION_CARDS: ExplorationCard[] = [
  card('Derelict Vessel', 'frontier', 2, 'Draw 1 secret objective.', 'pok', ['secret-objective']),
  card(
    'Enigmatic Device',
    'frontier',
    2,
    'Place this card face up in your play area. Action: You may spend 6 resources and purge this card to research 1 technology.',
    'pok',
    ['tech-skip'],
  ),
  card('Gamma Relay', 'frontier', 1, 'Place a gamma wormhole token in this system. Then, purge this card.', 'pok', [
    'wormhole',
  ]),
  card('Ion Storm', 'frontier', 1, 'Place the ion storm token in this system.', 'pok', ['wormhole', 'frontier-token']),
  card('Lost Crew', 'frontier', 2, 'Draw 2 action cards.', 'pok', ['action-card']),
  card(
    'Merchant Station',
    'frontier',
    2,
    'You may replenish your commodities, or you may convert your commodities to trade goods.',
    'pok',
    ['commodity', 'trade-good'],
  ),
  card('Mirage', 'frontier', 1, 'Place the Mirage planet token in this system. Gain the Mirage planet card and ready it.', 'pok', [
    'planet',
  ]),
  card('Unknown Relic Fragment', 'frontier', 3, 'This card counts as a relic fragment of any type.', 'pok', ['fragment']),
  card('Dead World', 'frontier', 1, 'Draw 1 relic.', 'codex 3', ['relic']),
  card('Entropic Field', 'frontier', 1, 'Gain 1 command token and 2 trade goods.', 'codex 3', [
    'command-token',
    'trade-good',
  ]),
  card('Keleres Ship', 'frontier', 2, 'Gain 2 command tokens.', 'codex 3', ['command-token']),
  card('Major Entropic Field', 'frontier', 1, 'Gain 1 command token and 3 trade goods.', 'codex 3', [
    'command-token',
    'trade-good',
  ]),
  card('Minor Entropic Field', 'frontier', 1, 'Gain 1 command token and 1 trade good.', 'codex 3', [
    'command-token',
    'trade-good',
  ]),
]

export const EXPLORATION_DECKS: Record<ExplorationTrait, ExplorationDeck> = {
  cultural: { trait: 'cultural', cards: CULTURAL_EXPLORATION_CARDS },
  hazardous: { trait: 'hazardous', cards: HAZARDOUS_EXPLORATION_CARDS },
  industrial: { trait: 'industrial', cards: INDUSTRIAL_EXPLORATION_CARDS },
  frontier: { trait: 'frontier', cards: FRONTIER_EXPLORATION_CARDS },
}

export const EXPLORATION_OUTCOMES: Record<ExplorationTrait, ExplorationOutcomeDefinition[]> = {
  cultural: [
    { id: 'fragment', label: 'Relic Fragment', tags: ['fragment'] },
    { id: 'unit-generation', label: 'Unit/infantry generation', tags: ['unit-production', 'infantry'] },
    { id: 'attachment', label: 'Attachments', tags: ['attachment'] },
    { id: 'wormhole', label: 'Gamma Wormhole', tags: ['wormhole'] },
  ],
  hazardous: [
    { id: 'fragment', label: 'Relic Fragment', tags: ['fragment'] },
    { id: 'mech-payoff', label: 'Mech/infantry payoff', tags: ['mech-payoff'] },
    { id: 'attachment', label: 'Permanent attachments', tags: ['attachment'] },
  ],
  industrial: [
    { id: 'fragment', label: 'Relic Fragment', tags: ['fragment'] },
    { id: 'economy', label: 'Economy/flexible cards', tags: ['commodity', 'trade-good', 'mech'] },
    { id: 'tech-skip', label: 'Tech-skip attachments', tags: ['tech-skip'] },
    { id: 'local-fabricators', label: 'Local Fabricators', tags: ['mech'] },
  ],
  frontier: [
    { id: 'fragment', label: 'Unknown Relic Fragment', tags: ['fragment'] },
    { id: 'economy', label: 'Trade goods or command tokens', tags: ['trade-good', 'command-token'] },
    { id: 'cards', label: 'Action or secret objectives', tags: ['action-card', 'secret-objective'] },
    { id: 'wormhole', label: 'Wormhole/token effects', tags: ['wormhole', 'frontier-token'] },
  ],
}

export const EXPLORATION_TRAITS: ExplorationTrait[] = ['cultural', 'hazardous', 'industrial', 'frontier']

export function getExplorationDeck(trait: ExplorationTrait): ExplorationDeck {
  return EXPLORATION_DECKS[trait]
}

export function explorationDeckTotal(trait: ExplorationTrait): number {
  return EXPLORATION_DECKS[trait].cards.reduce((total, next) => total + next.quantity, 0)
}
