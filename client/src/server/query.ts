import { exactMatches, fuzzyMatches } from '../lib/cardSearch'
import type { CategoryId, SearchableCard } from './categories'
import { filterByCategory } from './categories'

export const DEFAULT_SEARCH_LIMIT = 50
export const GLOBAL_SEARCH_LIMIT = 120

const EXPLORATION_TYPE_ORDER = ['cultural', 'industrial', 'hazardous', 'frontier'] as const
const TECH_COLOR_ORDER = ['blue', 'yellow', 'green', 'red', 'unit upgrade', 'nekro'] as const
const LEADER_TYPE_ORDER = ['agent', 'commander', 'hero'] as const
const UNIT_CLASS_ORDER: Record<string, number> = {
  flagship: 1,
  mech: 2,
}

export const FACTION_ORDER = [
  'arborec',
  'barony',
  'saar',
  'muaat',
  'hacan',
  'sol',
  'ghosts',
  'lizix',
  'mentak',
  'naalu',
  'nekro',
  'sardakk',
  'jolnar',
  'winnu',
  'xxcha',
  'yin',
  'yssaril',
  'argent',
  'empyrean',
  'mahact',
  'nra',
  'nomad',
  'titans',
  'cabal',
  'keleres',
  'crimson',
  'deepwrought',
  'firmament',
  'obsidian',
  'bastion',
  'lizards',
  'avarice',
  'janovet',
  'viroset',
  'lakoe',
  'aur',
  'ruby',
  'saint',
  'lurch',
]

export interface CardQuery {
  query?: string
  category?: CategoryId
  factionId?: string
  limit?: number
}

export interface GroupedCards {
  action: SearchableCard[]
  agenda: SearchableCard[]
  strategy: SearchableCard[]
  public_objective: SearchableCard[]
  secret_objective: SearchableCard[]
  legendary_planet: SearchableCard[]
  exploration: SearchableCard[]
  relic: SearchableCard[]
  faction_ability: SearchableCard[]
  faction_leader: SearchableCard[]
  promissory_note_general: SearchableCard[]
  promissory_note_faction: SearchableCard[]
  breakthrough: SearchableCard[]
  technology_general: SearchableCard[]
  technology_faction: SearchableCard[]
  galactic_event: SearchableCard[]
  plot: SearchableCard[]
  unit_general: SearchableCard[]
  unit_faction: SearchableCard[]
  unit_upgrade_general: SearchableCard[]
  unit_upgrade_faction: SearchableCard[]
}

export function sortByName(cards: SearchableCard[]): SearchableCard[] {
  return [...cards].sort((a, b) => a.name.localeCompare(b.name))
}

function sortByExploration(cards: SearchableCard[]): SearchableCard[] {
  return [...cards].sort((a, b) => {
    if (a.type !== 'exploration' || b.type !== 'exploration') return 0
    const aIndex = EXPLORATION_TYPE_ORDER.indexOf((a.explorationType ?? '').toLowerCase() as (typeof EXPLORATION_TYPE_ORDER)[number])
    const bIndex = EXPLORATION_TYPE_ORDER.indexOf((b.explorationType ?? '').toLowerCase() as (typeof EXPLORATION_TYPE_ORDER)[number])
    if (aIndex !== bIndex) return (aIndex >= 0 ? aIndex : 999) - (bIndex >= 0 ? bIndex : 999)
    return a.name.localeCompare(b.name)
  })
}

function sortByInitiative(cards: SearchableCard[]): SearchableCard[] {
  return [...cards].sort((a, b) => {
    const aInitiative = (a.type === 'strategy' ? Number.parseInt(a.initiative, 10) : 0) || 0
    const bInitiative = (b.type === 'strategy' ? Number.parseInt(b.initiative, 10) : 0) || 0
    return aInitiative - bInitiative
  })
}

function getTechSortKey(card: SearchableCard): { colorIndex: number; prereqCount: number } {
  if (card.type !== 'technology') return { colorIndex: 999, prereqCount: 0 }
  const factionId = (card.factionId ?? '').trim().toLowerCase()
  const techType = (card.techType ?? '').trim().toLowerCase()
  let colorIndex = TECH_COLOR_ORDER.indexOf('nekro')
  if (factionId === 'nekro') {
    colorIndex = TECH_COLOR_ORDER.indexOf('nekro')
  } else if (techType === 'unit upgrade') {
    colorIndex = TECH_COLOR_ORDER.indexOf('unit upgrade')
  } else {
    const index = TECH_COLOR_ORDER.indexOf(techType as (typeof TECH_COLOR_ORDER)[number])
    colorIndex = index >= 0 ? index : 999
  }
  const prereq = (card.prerequisites ?? '').trim()
  const prereqCount = !prereq || prereq === '[]' ? 0 : prereq.replace(/^\[|\]$/g, '').split(',').filter(Boolean).length
  return { colorIndex, prereqCount }
}

function sortByTechnology(cards: SearchableCard[]): SearchableCard[] {
  return [...cards].sort((a, b) => {
    const aKey = getTechSortKey(a)
    const bKey = getTechSortKey(b)
    if (aKey.colorIndex !== bKey.colorIndex) return aKey.colorIndex - bKey.colorIndex
    return aKey.prereqCount - bKey.prereqCount
  })
}

function sortByTechnologyFaction(cards: SearchableCard[]): SearchableCard[] {
  return [...cards].sort((a, b) => {
    if (a.type !== 'technology' || b.type !== 'technology') return 0
    const factionCompare = (a.factionId ?? '').localeCompare(b.factionId ?? '')
    if (factionCompare !== 0) return factionCompare
    const aKey = getTechSortKey(a)
    const bKey = getTechSortKey(b)
    if (aKey.colorIndex !== bKey.colorIndex) return aKey.colorIndex - bKey.colorIndex
    return aKey.prereqCount - bKey.prereqCount
  })
}

function sortByFactionLeader(cards: SearchableCard[]): SearchableCard[] {
  return [...cards].sort((a, b) => {
    if (a.type !== 'faction_leader' || b.type !== 'faction_leader') return 0
    const factionCompare = (a.factionId ?? '').localeCompare(b.factionId ?? '')
    if (factionCompare !== 0) return factionCompare
    const aIndex = LEADER_TYPE_ORDER.indexOf((a.leaderType ?? '').toLowerCase() as (typeof LEADER_TYPE_ORDER)[number])
    const bIndex = LEADER_TYPE_ORDER.indexOf((b.leaderType ?? '').toLowerCase() as (typeof LEADER_TYPE_ORDER)[number])
    return (aIndex >= 0 ? aIndex : 999) - (bIndex >= 0 ? bIndex : 999)
  })
}

function parseUnitCost(cost: string): number {
  const parsed = Number.parseFloat((cost ?? '').trim())
  return Number.isFinite(parsed) ? parsed : Infinity
}

function getUnitClassOrder(unit: string): number {
  return UNIT_CLASS_ORDER[(unit ?? '').toLowerCase()] ?? 0
}

function sortByUnitGeneral(cards: SearchableCard[]): SearchableCard[] {
  return [...cards].sort((a, b) => {
    if (a.type !== 'unit' || b.type !== 'unit') return 0
    const costCompare = parseUnitCost(a.cost) - parseUnitCost(b.cost)
    return costCompare !== 0 ? costCompare : a.name.localeCompare(b.name)
  })
}

function factionIndex(factionId: string): number {
  const index = FACTION_ORDER.indexOf(factionId.toLowerCase())
  return index >= 0 ? index : 999
}

function sortByUnitFaction(cards: SearchableCard[]): SearchableCard[] {
  return [...cards].sort((a, b) => {
    if (a.type !== 'unit' || b.type !== 'unit') return 0
    const factionCompare = factionIndex(a.factionId ?? '') - factionIndex(b.factionId ?? '')
    if (factionCompare !== 0) return factionCompare
    const classCompare = getUnitClassOrder(a.unit) - getUnitClassOrder(b.unit)
    if (classCompare !== 0) return classCompare
    const costCompare = parseUnitCost(a.cost) - parseUnitCost(b.cost)
    return costCompare !== 0 ? costCompare : a.name.localeCompare(b.name)
  })
}

export function groupCards(cards: SearchableCard[]): GroupedCards {
  const explorationCards = cards.filter((card) => card.type === 'exploration')
  const promissoryNotes = cards.filter((card) => card.type === 'promissory_note')
  const technologies = cards.filter((card) => card.type === 'technology')
  const units = cards.filter((card) => card.type === 'unit')
  const unitUpgrades = technologies.filter((card) => (card.techType ?? '').toLowerCase() === 'unit upgrade')

  return {
    action: sortByName(cards.filter((card) => card.type === 'action')),
    agenda: sortByName(cards.filter((card) => card.type === 'agenda')),
    strategy: sortByInitiative(cards.filter((card) => card.type === 'strategy')),
    public_objective: sortByName(cards.filter((card) => card.type === 'public_objective')),
    secret_objective: sortByName(cards.filter((card) => card.type === 'secret_objective')),
    legendary_planet: sortByName(cards.filter((card) => card.type === 'legendary_planet')),
    exploration: sortByExploration(explorationCards.filter((card) => (card.explorationType ?? '').toLowerCase() !== 'relic')),
    relic: sortByName(explorationCards.filter((card) => (card.explorationType ?? '').toLowerCase() === 'relic')),
    faction_ability: sortByName(cards.filter((card) => card.type === 'faction_ability')),
    faction_leader: sortByFactionLeader(cards.filter((card) => card.type === 'faction_leader')),
    promissory_note_general: sortByName(promissoryNotes.filter((card) => !(card.factionId ?? '').trim())),
    promissory_note_faction: sortByName(promissoryNotes.filter((card) => (card.factionId ?? '').trim() !== '')),
    breakthrough: sortByName(cards.filter((card) => card.type === 'breakthrough')),
    technology_general: sortByTechnology(technologies.filter((card) => !(card.factionId ?? '').trim())),
    technology_faction: sortByTechnologyFaction(technologies.filter((card) => (card.factionId ?? '').trim() !== '')),
    galactic_event: sortByName(cards.filter((card) => card.type === 'galactic_event')),
    plot: sortByName(cards.filter((card) => card.type === 'plot')),
    unit_general: sortByUnitGeneral(units.filter((card) => !(card.factionId ?? '').trim())),
    unit_faction: sortByUnitFaction(units.filter((card) => (card.factionId ?? '').trim() !== '')),
    unit_upgrade_general: sortByTechnology(unitUpgrades.filter((card) => !(card.factionId ?? '').trim())),
    unit_upgrade_faction: sortByTechnologyFaction(unitUpgrades.filter((card) => (card.factionId ?? '').trim() !== '')),
  }
}

export function sortForCategory(cards: SearchableCard[], category: CategoryId | undefined): SearchableCard[] {
  if (category === 'strategy') return sortByInitiative(cards)
  if (category === 'exploration') return sortByExploration(cards)
  if (category === 'technology_general') return sortByTechnology(cards)
  if (category === 'technology_faction') return sortByTechnologyFaction(cards)
  if (category === 'faction_leader') return sortByFactionLeader(cards)
  if (category === 'unit_general') return sortByUnitGeneral(cards)
  if (category === 'unit_faction') return sortByUnitFaction(cards)
  if (category === 'unit') {
    const unitCards = cards.filter((card) => card.type === 'unit')
    const unitUpgradeTechs = cards.filter((card) => card.type === 'technology' && (card.techType ?? '').toLowerCase() === 'unit upgrade')
    return [
      ...sortByUnitGeneral(unitCards.filter((card) => !(card.factionId ?? '').trim())),
      ...sortByUnitFaction(unitCards.filter((card) => (card.factionId ?? '').trim() !== '')),
      ...sortByTechnology(unitUpgradeTechs.filter((card) => !('factionId' in card && (card.factionId ?? '').trim()))),
      ...sortByTechnologyFaction(unitUpgradeTechs.filter((card) => 'factionId' in card && (card.factionId ?? '').trim() !== '')),
    ]
  }
  return sortByName(cards)
}

export function queryCards(cards: SearchableCard[], options: CardQuery): SearchableCard[] {
  let result = filterByCategory(cards, options.category)
  const factionId = options.factionId
  if (factionId) {
    result = result.filter((card) => {
      if ('factionId' in card && card.factionId === factionId) return true
      return card.type === 'plot' && card.factionIds.includes(factionId)
    })
  }
  const query = (options.query ?? '').trim()
  if (!query) {
    const sorted = sortForCategory(result, options.category)
    return options.limit ? sorted.slice(0, options.limit) : sorted
  }
  const exact = exactMatches(result, query)
  const fuzzy = fuzzyMatches(result, query, new Set(exact.map((card) => card.id)))
  return [...exact, ...fuzzy].slice(0, options.limit ?? DEFAULT_SEARCH_LIMIT)
}
