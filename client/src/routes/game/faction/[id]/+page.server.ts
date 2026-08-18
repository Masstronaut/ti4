import { error } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { loadCatalog } from '../../../../server/catalog'
import { filterVisibleCards, resolveFilterOptions } from '../../../../server/expansions'
import { buildFactionReference } from '../../../../lib/game/factionSetup'

export const load: PageServerLoad = async ({ params }) => {
  const catalog = await loadCatalog()
  const faction = catalog.factions.find((candidate) => candidate.id === params.id)
  if (!faction) error(404, `Unknown faction: ${params.id}`)

  const visible = filterVisibleCards(catalog.cards, resolveFilterOptions({}))
  return { reference: buildFactionReference(faction, visible) }
}
