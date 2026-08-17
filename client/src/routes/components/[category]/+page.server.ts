import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { componentTypeView, facetOptions, findComponentType } from '../../../lib/lookup'
import { filterByCategory } from '../../../server/categories'
import { loadCatalog } from '../../../server/catalog'
import { DEFAULT_EXPANSIONS, parseExpansionList } from '../../../server/expansions'
import { sortForCategory } from '../../../server/query'

export const load: PageServerLoad = async ({ params, url }) => {
  const componentType = findComponentType(params.category)
  if (!componentType) error(404, 'Unknown component type')
  if (params.category !== componentType.slug) redirect(308, `/components/${componentType.slug}${url.search}`)

  const selectedExpansions = url.searchParams.has('expansions') ? (parseExpansionList(url.searchParams.getAll('expansions')) ?? []) : DEFAULT_EXPANSIONS
  const includeRetired = url.searchParams.getAll('includeRetired').at(-1) !== 'false'
  const query = url.searchParams.get('q') ?? undefined
  const factionId = url.searchParams.get('factionId') ?? undefined
  const catalog = await loadCatalog()
  const cards = sortForCategory(filterByCategory(catalog.cards, componentType.category), componentType.category)
  const facetData = componentType.facets.map((facet) => ({
    key: facet.key,
    label: facet.label,
    selected: url.searchParams.get(facet.key) ?? '',
    options: facetOptions(cards, facet),
  }))

  return {
    componentType: componentTypeView(componentType),
    cards,
    allCards: catalog.cards,
    baseCount: cards.length,
    facets: facetData,
    query: query ?? '',
    factionId: factionId ?? '',
    selectedExpansions,
    includeRetired,
  }
}
