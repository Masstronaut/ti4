import type { LayoutServerLoad } from './$types'
import { listFactions, metadata } from '../server/api'
import { parseExpansionList } from '../server/expansions'

function filtersFromUrl(url: URL) {
  const includeRetired = url.searchParams.getAll('includeRetired').at(-1)
  return {
    expansions: url.searchParams.has('expansions') ? parseExpansionList(url.searchParams.getAll('expansions')) : undefined,
    includeRetired: includeRetired !== 'false',
  }
}

export const load: LayoutServerLoad = async ({ url }) => {
  const filters = filtersFromUrl(url)
  const [meta, factionData] = await Promise.all([metadata(filters), listFactions(filters)])

  return {
    meta,
    factions: factionData.factions,
    priorityFactions: factionData.priorityFactions,
  }
}
