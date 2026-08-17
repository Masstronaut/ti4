import type { PageServerLoad } from './$types'
import { listCards } from '../server/api'
import { COMPONENT_TYPES, componentTypeView } from '../lib/lookup'

export const load: PageServerLoad = async () => {
  const spotlight = await Promise.all(
    COMPONENT_TYPES.slice(0, 6).map(async (type) => ({
      type: componentTypeView(type),
      result: await listCards({ category: type.category, includeRetired: false, limit: 3 }),
    }))
  )

  return {
    spotlight: spotlight.map((entry) => ({
      type: entry.type,
      cards: entry.result.cards,
      count: entry.result.count,
    })),
  }
}
