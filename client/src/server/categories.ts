import type { CardItem } from '../types'

export const CATEGORY_IDS = [
  'action',
  'agenda',
  'strategy',
  'public_objective',
  'secret_objective',
  'legendary_planet',
  'exploration',
  'relic',
  'faction_ability',
  'faction_leader',
  'promissory_note',
  'promissory_note_general',
  'promissory_note_faction',
  'breakthrough',
  'technology',
  'technology_general',
  'technology_faction',
  'galactic_event',
  'plot',
  'unit',
  'unit_general',
  'unit_faction',
] as const

export type CategoryId = (typeof CATEGORY_IDS)[number]

export type SearchableCard = CardItem & { id: string }

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  action: 'Action Cards',
  agenda: 'Agendas',
  strategy: 'Strategy Cards',
  public_objective: 'Public Objectives',
  secret_objective: 'Secret Objectives',
  legendary_planet: 'Legendary Planets',
  exploration: 'Exploration',
  relic: 'Relics',
  faction_ability: 'Faction Abilities',
  faction_leader: 'Faction Leaders',
  promissory_note: 'Promissory Notes',
  promissory_note_general: 'General Promissory Notes',
  promissory_note_faction: 'Faction Promissory Notes',
  breakthrough: 'Breakthroughs',
  technology: 'Technologies',
  technology_general: 'General Technologies',
  technology_faction: 'Faction Technologies',
  galactic_event: 'Galactic Events',
  plot: 'Plots',
  unit: 'Units & Upgrades',
  unit_general: 'General Units',
  unit_faction: 'Faction Units',
}

const CATEGORY_SLUGS: Record<string, CategoryId> = {
  action_cards: 'action',
  agendas: 'agenda',
  strategy_cards: 'strategy',
  public_objectives: 'public_objective',
  secret_objectives: 'secret_objective',
  legendary_planets: 'legendary_planet',
  relics: 'relic',
  faction_abilities: 'faction_ability',
  faction_leaders: 'faction_leader',
  promissory_notes: 'promissory_note',
  breakthroughs: 'breakthrough',
  technologies: 'technology',
  galactic_events: 'galactic_event',
  plots: 'plot',
  units: 'unit',
  upgrades: 'unit',
}

export function normalizeCategory(value: string | undefined | null): CategoryId | undefined {
  const normalized = (value ?? '').trim().toLowerCase().replace(/[-\s]+/g, '_')
  if (!normalized) return undefined
  if ((CATEGORY_IDS as readonly string[]).includes(normalized)) return normalized as CategoryId
  return CATEGORY_SLUGS[normalized]
}

export function categoryMatches(card: SearchableCard, category: CategoryId): boolean {
  if (category === 'promissory_note_general') {
    return card.type === 'promissory_note' && !(card.factionId ?? '').trim()
  }
  if (category === 'promissory_note_faction') {
    return card.type === 'promissory_note' && (card.factionId ?? '').trim() !== ''
  }
  if (category === 'technology_general') {
    return card.type === 'technology' && !(card.factionId ?? '').trim()
  }
  if (category === 'technology_faction') {
    return card.type === 'technology' && (card.factionId ?? '').trim() !== ''
  }
  if (category === 'unit_general') {
    return card.type === 'unit' && !(card.factionId ?? '').trim()
  }
  if (category === 'unit_faction') {
    return card.type === 'unit' && (card.factionId ?? '').trim() !== ''
  }
  if (category === 'unit') {
    return card.type === 'unit' || (card.type === 'technology' && (card.techType ?? '').toLowerCase() === 'unit upgrade')
  }
  if (category === 'relic') {
    return card.type === 'exploration' && (card.explorationType ?? '').toLowerCase() === 'relic'
  }
  if (category === 'exploration') {
    return card.type === 'exploration' && (card.explorationType ?? '').toLowerCase() !== 'relic'
  }
  return card.type === category
}

export function filterByCategory(cards: SearchableCard[], category: CategoryId | undefined): SearchableCard[] {
  if (!category) return cards
  return cards.filter((card) => categoryMatches(card, category))
}
