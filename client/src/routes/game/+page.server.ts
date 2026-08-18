import type { PageServerLoad } from './$types'
import { loadCatalog } from '../../server/catalog'
import { filterFactions, filterVisibleCards, resolveFilterOptions } from '../../server/expansions'

/**
 * Catalog entries needed for fuzzy data entry. Kept to labels and ids so the
 * session never duplicates static definitions.
 */
export const load: PageServerLoad = async () => {
  const catalog = await loadCatalog()
  const filters = resolveFilterOptions({})
  const visible = filterVisibleCards(catalog.cards, filters)
  const { factions } = filterFactions(catalog.factions, filters)

  return {
    factionOptions: factions.map((faction) => ({
      id: faction.id,
      name: faction.name,
      version: faction.version,
    })),
    technologyOptions: visible
      .filter((card) => card.type === 'technology')
      .map((card) => ({
        id: card.id,
        name: card.name,
        techType: card.type === 'technology' ? card.techType : '',
        factionId: card.type === 'technology' ? card.factionId : '',
        factionName: card.type === 'technology' ? (card.factionName ?? '') : '',
      })),
  }
}
