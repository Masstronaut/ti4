import type { SearchableCard } from '../server/categories'

export const EXPANSION_IDS = [
  'pok',
  'codex1',
  'codex2',
  'codex3',
  'codex4',
  'thundersEdge',
  'twilightsFall',
] as const

export type ExpansionId = (typeof EXPANSION_IDS)[number]

export const DEFAULT_EXPANSIONS: ExpansionId[] = ['pok', 'codex1', 'codex2', 'codex3', 'codex4', 'thundersEdge']

export const EXPANSION_TO_VERSION: Record<ExpansionId, string> = {
  pok: 'pok',
  codex1: 'codex 1',
  codex2: 'codex 2',
  codex3: 'codex 3',
  codex4: 'codex 4',
  thundersEdge: 'thunders edge',
  twilightsFall: 'twilights fall',
}

export interface FilterOptions {
  expansions?: Iterable<ExpansionId>
  includeRetired?: boolean
}

export interface ResolvedFilterOptions {
  expansions: Set<ExpansionId>
  includeRetired: boolean
}

const EXPANSION_ALIASES: Record<string, ExpansionId> = {
  pok: 'pok',
  prophecyofkings: 'pok',
  prophecy_of_kings: 'pok',
  codex1: 'codex1',
  codex_1: 'codex1',
  codex2: 'codex2',
  codex_2: 'codex2',
  codex3: 'codex3',
  codex_3: 'codex3',
  codex4: 'codex4',
  codex_4: 'codex4',
  te: 'thundersEdge',
  thundersedge: 'thundersEdge',
  thunder_edge: 'thundersEdge',
  thunders_edge: 'thundersEdge',
  "thunder's_edge": 'thundersEdge',
  tf: 'twilightsFall',
  twilightsfall: 'twilightsFall',
  twilights_fall: 'twilightsFall',
  "twilight's_fall": 'twilightsFall',
}

const VERSION_TO_EXPANSION_IDS: Record<string, ExpansionId[]> = {
  'base game': [...EXPANSION_IDS],
  pok: ['pok', 'codex1', 'codex2', 'codex3', 'codex4', 'thundersEdge'],
  'codex 1': ['codex1', 'codex2', 'codex3', 'codex4', 'thundersEdge'],
  'codex 2': ['codex2', 'codex3', 'codex4', 'thundersEdge'],
  'codex 3': ['codex3', 'codex4', 'thundersEdge'],
  'codex 4': ['codex4', 'thundersEdge'],
  'thunders edge': ['thundersEdge'],
}

const EXCLUDE_IN_TO_EXPANSION_ID: Record<string, ExpansionId> = {
  pok: 'pok',
  'codex 1': 'codex1',
  'codex 2': 'codex2',
  'codex 3': 'codex3',
  'codex 4': 'codex4',
  'thunders edge': 'thundersEdge',
}

function normalized(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

export function parseExpansionList(value: string | string[] | undefined | null): ExpansionId[] | undefined {
  if (value === undefined || value === null) return undefined
  const parts = (Array.isArray(value) ? value : [value]).flatMap((part) => part.split(','))
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const normalizedPart = part.toLowerCase().replace(/[-\s]+/g, '_').replace(/[^a-z0-9_']/g, '')
      return EXPANSION_ALIASES[normalizedPart] ?? EXPANSION_ALIASES[normalizedPart.replace(/_/g, '')]
    })
    .filter((id): id is ExpansionId => Boolean(id))
}

export function normalizeExpansions(ids: Iterable<ExpansionId> | undefined): Set<ExpansionId> {
  const selected = new Set(ids ?? DEFAULT_EXPANSIONS)
  if (selected.has('thundersEdge')) {
    selected.add('codex1')
    selected.add('codex2')
    selected.add('codex3')
    selected.add('codex4')
  }
  if (selected.has('twilightsFall')) {
    selected.add('thundersEdge')
    selected.add('codex1')
    selected.add('codex2')
    selected.add('codex3')
    selected.add('codex4')
  }
  return selected
}

export function resolveFilterOptions(options: FilterOptions = {}): ResolvedFilterOptions {
  return {
    expansions: normalizeExpansions(options.expansions),
    includeRetired: options.includeRetired ?? true,
  }
}

export function expansionIdsToVersions(ids: Set<ExpansionId>): Set<string> {
  return new Set([...ids].map((id) => EXPANSION_TO_VERSION[id]))
}

export function cardVersionMatchesExpansions(cardVersion: string | undefined, selectedVersions: Set<string>): boolean {
  const version = normalized(cardVersion)
  return !version || version === 'base game' || selectedVersions.has(version)
}

export function isExcludedByExcludeAfter(excludeAfter: string | undefined, selectedExpansions: Set<ExpansionId>): boolean {
  const value = normalized(excludeAfter)
  if (!value) return false
  return (VERSION_TO_EXPANSION_IDS[value] ?? []).some((id) => selectedExpansions.has(id))
}

export function isExcludedByExcludeIn(excludeIn: string | undefined, selectedExpansions: Set<ExpansionId>): boolean {
  const id = EXCLUDE_IN_TO_EXPANSION_ID[normalized(excludeIn)]
  return id ? selectedExpansions.has(id) : false
}

function baseName(name: string): string {
  return name.replace(/\u03a9/g, '').replace(/\s+/g, ' ').trim()
}

function countOmegas(value: string): number {
  return value.match(/\u03a9/g)?.length ?? 0
}

export function filterToLatestOmega<T extends { name: string; type: string; factionId?: string }>(cards: T[]): T[] {
  const groups = new Map<string, T[]>()
  for (const card of cards) {
    const key = `${card.type}:${baseName(card.name)}:${card.factionId ?? ''}`
    groups.set(key, [...(groups.get(key) ?? []), card])
  }
  return [...groups.values()].map((group) => group.reduce((best, card) => (countOmegas(card.name) >= countOmegas(best.name) ? card : best)))
}

export function filterVisibleCards(cards: SearchableCard[], options: FilterOptions = {}): SearchableCard[] {
  const { expansions: selectedExpansions, includeRetired } = resolveFilterOptions(options)
  const versions = expansionIdsToVersions(selectedExpansions)
  let result = cards.filter((card) => cardVersionMatchesExpansions('version' in card ? card.version : undefined, versions))

  if (!includeRetired) {
    result = result.filter((card) => {
      const excludeAfter = 'excludeAfter' in card ? card.excludeAfter : undefined
      if (excludeAfter && isExcludedByExcludeAfter(excludeAfter, selectedExpansions)) return false
      if (card.type === 'agenda' && isExcludedByExcludeIn(card.excludeIn, selectedExpansions)) return false
      return true
    })
    if (selectedExpansions.has('twilightsFall')) {
      const pokSelected = selectedExpansions.has('pok')
      result = result.filter((card) => {
        if (card.type !== 'technology' || (card.factionId ?? '').trim()) return true
        if (normalized(card.version) !== 'twilights fall') return true
        const base = baseName(card.name)
        if (base !== 'Wavelength' && base !== 'Antimatter') return true
        return card.requiresPok === true ? pokSelected : !pokSelected
      })
    }
    result = filterToLatestOmega(result)
  }

  if (!selectedExpansions.has('pok')) {
    result = result.filter((card) => {
      if (card.type === 'faction_leader' && normalized(card.version) !== 'twilights fall') return false
      if (card.type === 'exploration' && normalized(card.explorationType) !== 'relic') return false
      if (card.type === 'unit' && normalized(card.unit) === 'mech') return false
      return !(card.type === 'galactic_event' && card.requiresPok)
    })
  }

  if (!selectedExpansions.has('thundersEdge')) {
    result = result.filter((card) => card.type !== 'breakthrough' && card.type !== 'galactic_event')
  }

  const hasRelicExpansion =
    selectedExpansions.has('pok') || selectedExpansions.has('codex2') || selectedExpansions.has('codex4') || selectedExpansions.has('thundersEdge')
  if (!hasRelicExpansion) {
    result = result.filter((card) => !(card.type === 'exploration' && normalized(card.explorationType) === 'relic'))
  }

  const hasLegendaryPlanetExpansion = selectedExpansions.has('pok') || selectedExpansions.has('codex3') || selectedExpansions.has('thundersEdge')
  if (!hasLegendaryPlanetExpansion) {
    result = result.filter((card) => card.type !== 'legendary_planet')
  }

  if (selectedExpansions.has('twilightsFall')) {
    result = result.filter((card) => {
      if (card.type === 'plot' || card.type === 'galactic_event') return false
      if ('excludeInTwilightsFall' in card && card.excludeInTwilightsFall) return false
      if (
        ['action', 'agenda', 'faction_leader', 'faction_ability', 'strategy', 'unit', 'technology', 'breakthrough', 'promissory_note'].includes(
          card.type,
        ) &&
        normalized('version' in card ? card.version : undefined) !== 'twilights fall'
      ) {
        return false
      }
      if (!selectedExpansions.has('pok') && 'requiresPok' in card && card.requiresPok) return false
      if (card.type === 'technology' && selectedExpansions.has('pok') && !card.requiresPok && !card.factionId) return false
      return true
    })
  }

  return result
}
