import type { PageServerLoad } from './$types'
import { loadCatalog } from '../../server/catalog'
import { DEFAULT_EXPANSIONS, parseExpansionList } from '../../server/expansions'
import { sortForCategory } from '../../server/query'

export const load: PageServerLoad = async ({ url }) => {
  const selectedExpansions = url.searchParams.has('expansions') ? (parseExpansionList(url.searchParams.getAll('expansions')) ?? []) : DEFAULT_EXPANSIONS
  const includeRetired = url.searchParams.getAll('includeRetired').at(-1) !== 'false'
  const query = url.searchParams.get('q') ?? ''
  const catalog = await loadCatalog()

  return {
    cards: sortForCategory(catalog.cards, undefined),
    query,
    includeRetired,
    selectedExpansions,
  }
}
