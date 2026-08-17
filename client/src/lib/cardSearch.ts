import { Fzf, type FzfResultItem } from 'fzf'
import type { SearchableCard } from '../server/categories'
import { filterVisibleCards, type ExpansionId } from './expansions'

const FUZZY_LIMIT = 120
const FUZZY_CHUNK_SIZE = 150

function normalized(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim()
}

export function cardSearchText(card: SearchableCard): string {
  return normalized([card.name, card.id, card.type, card.searchText].filter(Boolean).join(' '))
}

function matchesExact(card: SearchableCard, query: string): boolean {
  return cardSearchText(card).includes(query)
}

function createFzf(cards: SearchableCard[]): Fzf<SearchableCard[]> {
  return new Fzf(cards, {
    casing: 'case-insensitive',
    limit: FUZZY_LIMIT,
    selector: cardSearchText,
  })
}

function mergeRankedHits(hits: FzfResultItem<SearchableCard>[]): SearchableCard[] {
  const bestHits = new Map<string, FzfResultItem<SearchableCard>>()
  for (const hit of hits) {
    const existing = bestHits.get(hit.item.id)
    if (!existing || hit.score > existing.score) bestHits.set(hit.item.id, hit)
  }
  return [...bestHits.values()]
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .slice(0, FUZZY_LIMIT)
    .map((hit) => hit.item)
}

function waitForNextSearchChunk(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve))
}

export function filterVisibleForUi(cards: SearchableCard[], expansions: ExpansionId[], includeRetired: boolean): SearchableCard[] {
  return filterVisibleCards(cards, { expansions, includeRetired })
}

export function exactMatches(cards: SearchableCard[], query: string): SearchableCard[] {
  const term = normalized(query)
  return term ? cards.filter((card) => matchesExact(card, term)) : cards
}

export function fuzzyMatches(cards: SearchableCard[], query: string, excludedIds: Set<string>): SearchableCard[] {
  const term = normalized(query)
  if (!term) return []
  const candidates = cards.filter((card) => !excludedIds.has(card.id))
  return createFzf(candidates)
    .find(term)
    .map((hit) => hit.item)
}

export async function fuzzyMatchesProgressively(
  cards: SearchableCard[],
  query: string,
  excludedIds: Set<string>,
  onMatches: (matches: SearchableCard[]) => void,
): Promise<SearchableCard[]> {
  const term = normalized(query)
  if (!term) return []
  const candidates = cards.filter((card) => !excludedIds.has(card.id))
  const hits: FzfResultItem<SearchableCard>[] = []

  for (let index = 0; index < candidates.length; index += FUZZY_CHUNK_SIZE) {
    const chunk = candidates.slice(index, index + FUZZY_CHUNK_SIZE)
    hits.push(...createFzf(chunk).find(term))
    const matches = mergeRankedHits(hits)
    onMatches(matches)
    await waitForNextSearchChunk()
  }

  return mergeRankedHits(hits)
}

export function filterByFaction(cards: SearchableCard[], factionId: string): SearchableCard[] {
  const selected = factionId.trim().toLowerCase()
  if (!selected) return cards
  return cards.filter((card) => {
    if ('factionId' in card && (card.factionId ?? '').toLowerCase() === selected) return true
    return card.type === 'plot' && card.factionIds.some((id) => id.toLowerCase() === selected)
  })
}
