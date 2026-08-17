import type { CardItem } from '../types'
import {
  cardVersionMatchesExpansions,
  expansionIdsToVersions,
  resolveFilterOptions,
  type FilterOptions,
} from '../lib/expansions'
import type { Faction } from './catalog'
import type { SearchableCard } from './categories'

export {
  DEFAULT_EXPANSIONS,
  EXPANSION_IDS,
  EXPANSION_TO_VERSION,
  cardVersionMatchesExpansions,
  expansionIdsToVersions,
  filterToLatestOmega,
  filterVisibleCards,
  isExcludedByExcludeAfter,
  isExcludedByExcludeIn,
  normalizeExpansions,
  parseExpansionList,
  resolveFilterOptions,
} from '../lib/expansions'
export type { ExpansionId, FilterOptions, ResolvedFilterOptions } from '../lib/expansions'

function hasFactionId(card: CardItem): card is CardItem & { factionId: string } {
  return 'factionId' in card
}

export function filterFactions(factions: Faction[], options: FilterOptions = {}): { factions: Faction[]; priorityFactions: Faction[] } {
  const { expansions } = resolveFilterOptions(options)
  const versions = expansionIdsToVersions(expansions)
  let visible = factions.filter((faction) => cardVersionMatchesExpansions(faction.version, versions))
  if (expansions.has('twilightsFall')) {
    visible = visible.filter((faction) => faction.version.toLowerCase() === 'twilights fall')
  }
  const priorityFactions = expansions.has('twilightsFall')
    ? factions
        .filter((faction) => faction.version.toLowerCase() !== 'twilights fall')
        .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999))
    : []
  return { factions: visible, priorityFactions }
}

export function filterFactionCards(cards: SearchableCard[], factionId: string): SearchableCard[] {
  return cards.filter((card) => {
    if (hasFactionId(card) && card.factionId === factionId) return true
    if (card.type === 'plot' && card.factionIds.includes(factionId)) return true
    return card.type === 'legendary_planet' && card.factionId === factionId
  })
}
