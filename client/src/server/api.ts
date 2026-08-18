import { CATEGORY_IDS, CATEGORY_LABELS, filterByCategory, normalizeCategory, type CategoryId, type SearchableCard } from './categories'
import { loadCatalog, type Catalog, type Faction } from './catalog'
import {
  DEFAULT_EXPANSIONS,
  EXPANSION_IDS,
  EXPANSION_TO_VERSION,
  filterFactionCards,
  filterFactions,
  filterVisibleCards,
  parseExpansionList,
  resolveFilterOptions,
  type FilterOptions,
} from './expansions'
import { GLOBAL_SEARCH_LIMIT, groupCards, queryCards } from './query'

export interface RequestFilters extends FilterOptions {
  category?: CategoryId
  factionId?: string
  query?: string
  limit?: number
  grouped?: boolean
}

export interface AppliedFilters {
  expansions: string[]
  includeRetired: boolean
}

export interface MetadataResult {
  expansions: Array<{ id: string; version: string; selected: boolean }>
  defaults: { expansions: readonly string[]; includeRetired: boolean }
  categories: Array<{ id: CategoryId; label: string; count: number }>
  cards: number
  filters: AppliedFilters
}

export interface ListCardsResult {
  count: number
  cards: SearchableCard[]
  grouped?: ReturnType<typeof groupCards>
  filters: AppliedFilters & {
    category?: CategoryId
    factionId?: string
    query?: string
    limit?: number
  }
}

export interface ListCategoriesResult {
  categories: Array<{ id: CategoryId; label: string; count: number }>
  filters: AppliedFilters
}

export interface ListFactionsResult {
  factions: Faction[]
  priorityFactions: Faction[]
  filters: AppliedFilters
}

export interface GetFactionResult {
  faction: Faction
  count: number
  cards: SearchableCard[]
  grouped: ReturnType<typeof groupCards>
  filters: AppliedFilters
}

export interface ApiContext {
  catalog: Catalog
  filters: ReturnType<typeof resolveFilterOptions>
}

export function parseBoolean(value: string | null, defaultValue: boolean): boolean {
  if (value === null) return defaultValue
  return !['false', '0', 'no', 'off'].includes(value.trim().toLowerCase())
}

export function parseLimit(value: string | null, defaultValue: number): number {
  const parsed = Number.parseInt(value ?? '', 10)
  if (!Number.isFinite(parsed) || parsed <= 0) return defaultValue
  return Math.min(parsed, 500)
}

export function parseFilters(url: URL): RequestFilters {
  const expansionsParam = url.searchParams.has('expansions') ? url.searchParams.getAll('expansions') : undefined
  return {
    query: url.searchParams.get('q') ?? url.searchParams.get('query') ?? undefined,
    category: normalizeCategory(url.searchParams.get('category')),
    factionId: url.searchParams.get('factionId') ?? undefined,
    expansions: parseExpansionList(expansionsParam),
    includeRetired: parseBoolean(url.searchParams.get('includeRetired'), true),
    limit: url.searchParams.has('limit') ? parseLimit(url.searchParams.get('limit'), GLOBAL_SEARCH_LIMIT) : undefined,
    grouped: parseBoolean(url.searchParams.get('grouped'), false),
  }
}

export async function getApiContext(filters: FilterOptions = {}): Promise<ApiContext> {
  const catalog = await loadCatalog()
  return { catalog, filters: resolveFilterOptions(filters) }
}

export function visibleCards(context: ApiContext): SearchableCard[] {
  return filterVisibleCards(context.catalog.cards, context.filters)
}

export async function metadata(filters: FilterOptions = {}): Promise<MetadataResult> {
  const context = await getApiContext(filters)
  const cards = visibleCards(context)
  return {
    expansions: EXPANSION_IDS.map((id) => ({
      id,
      version: EXPANSION_TO_VERSION[id],
      selected: context.filters.expansions.has(id),
    })),
    defaults: {
      expansions: DEFAULT_EXPANSIONS,
      includeRetired: true,
    },
    categories: CATEGORY_IDS.map((id) => ({
      id,
      label: CATEGORY_LABELS[id],
      count: filterByCategory(cards, id).length,
    })),
    cards: cards.length,
    filters: {
      expansions: [...context.filters.expansions],
      includeRetired: context.filters.includeRetired,
    },
  }
}

export async function listCards(filters: RequestFilters = {}): Promise<ListCardsResult> {
  const context = await getApiContext(filters)
  const cards = queryCards(visibleCards(context), {
    query: filters.query,
    category: filters.category,
    factionId: filters.factionId,
    limit: filters.limit,
  })
  return {
    count: cards.length,
    cards,
    grouped: filters.grouped ? groupCards(cards) : undefined,
    filters: {
      expansions: [...context.filters.expansions],
      includeRetired: context.filters.includeRetired,
      category: filters.category,
      factionId: filters.factionId,
      query: filters.query,
      limit: filters.limit,
    },
  }
}

export async function listCategories(filters: FilterOptions = {}): Promise<ListCategoriesResult> {
  const context = await getApiContext(filters)
  const cards = visibleCards(context)
  return {
    categories: CATEGORY_IDS.map((id) => ({
      id,
      label: CATEGORY_LABELS[id],
      count: filterByCategory(cards, id).length,
    })).filter((category) => category.count > 0),
    filters: {
      expansions: [...context.filters.expansions],
      includeRetired: context.filters.includeRetired,
    },
  }
}

export async function listFactions(filters: FilterOptions = {}): Promise<ListFactionsResult> {
  const context = await getApiContext(filters)
  const factions = filterFactions(context.catalog.factions, context.filters)
  return {
    ...factions,
    filters: {
      expansions: [...context.filters.expansions],
      includeRetired: context.filters.includeRetired,
    },
  }
}

export async function getFaction(factionId: string, filters: FilterOptions = {}): Promise<GetFactionResult | undefined> {
  const context = await getApiContext(filters)
  const faction = context.catalog.factions.find((item) => item.id === factionId)
  if (!faction) return undefined
  const cards = filterFactionCards(visibleCards(context), factionId)
  return {
    faction,
    count: cards.length,
    cards,
    grouped: groupCards(cards),
    filters: {
      expansions: [...context.filters.expansions],
      includeRetired: context.filters.includeRetired,
    },
  }
}

export async function getCard(id: string, filters: FilterOptions = {}): Promise<SearchableCard | undefined> {
  const context = await getApiContext(filters)
  return visibleCards(context).find((card) => card.id === id)
}
