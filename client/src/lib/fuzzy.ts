import { Fzf } from 'fzf'

/**
 * Shared fuzzy-selection primitive used by every catalog-backed input.
 *
 * Ranking is tiered so that repeated entry builds muscle memory: an exact or
 * prefix hit always outranks a weaker subsequence hit regardless of how the
 * underlying fuzzy scorer feels about it.
 */

export interface FuzzyEntry<T = unknown> {
  id: string
  label: string
  /** Distinguishing metadata shown next to similarly named items. */
  secondary?: string
  aliases?: string[]
  /** Extra searchable terms (faction, type, colour, tile number...). */
  keywords?: string[]
  /** Static ranking nudge, e.g. general components over retired variants. */
  boost?: number
  value: T
}

export interface FuzzyCandidate<T> {
  entry: FuzzyEntry<T>
  /** Lower is better. */
  tier: number
  score: number
}

export interface FuzzySearchOptions<T> {
  limit?: number
  /** Removes contextually impossible candidates before ranking. */
  filter?: (entry: FuzzyEntry<T>) => boolean
  /** Context ranking nudge, e.g. current faction or expected component type. */
  rank?: (entry: FuzzyEntry<T>) => number
}

interface IndexedEntry<T> {
  entry: FuzzyEntry<T>
  label: string
  words: string[]
  initials: string
  terms: string[]
  haystack: string
}

export interface FuzzyIndex<T> {
  entries: Array<FuzzyEntry<T>>
  indexed: Array<IndexedEntry<T>>
  fzf: Fzf<Array<IndexedEntry<T>>>
}

const TIER_EXACT = 0
const TIER_LABEL_PREFIX = 1
const TIER_WORD_PREFIX = 2
const TIER_INITIALS = 3
const TIER_TERM_PREFIX = 4
const TIER_SUBSTRING = 5
const TIER_FUZZY = 6

const DEFAULT_LIMIT = 40

const ROMAN_TO_ARABIC: Record<string, string> = {
  i: '1',
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
  x: '10',
}

/**
 * Case, punctuation, apostrophe-style, diacritic, and spacing insensitive.
 * `Ragh's Call`, `Raghs Call`, and `RAGH’S  CALL` all normalize identically.
 */
export function normalizeTerm(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019\u02bc'`]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function words(value: string): string[] {
  return value.split(' ').filter(Boolean)
}

/** `Floating Factory II` -> `ff2`, so digit-style abbreviations still hit. */
function initialsOf(parts: string[]): string {
  return parts.map((part) => ROMAN_TO_ARABIC[part] ?? part[0] ?? '').join('')
}

/** Adds `Floating Factory 2` alongside `Floating Factory II`. */
function arabicVariant(parts: string[]): string | undefined {
  if (!parts.some((part) => ROMAN_TO_ARABIC[part])) return undefined
  return parts.map((part) => ROMAN_TO_ARABIC[part] ?? part).join(' ')
}

function indexEntry<T>(entry: FuzzyEntry<T>): IndexedEntry<T> {
  const label = normalizeTerm(entry.label)
  const parts = words(label)
  const terms = new Set<string>([label])
  const arabic = arabicVariant(parts)
  if (arabic) terms.add(arabic)
  for (const alias of entry.aliases ?? []) {
    const normalized = normalizeTerm(alias)
    if (normalized) terms.add(normalized)
  }
  const keywords = (entry.keywords ?? []).map(normalizeTerm).filter(Boolean)
  const secondary = normalizeTerm(entry.secondary ?? '')

  return {
    entry,
    label,
    words: parts,
    initials: initialsOf(parts),
    terms: [...terms],
    haystack: [...terms, ...keywords, secondary].filter(Boolean).join(' '),
  }
}

export function createFuzzyIndex<T>(entries: Array<FuzzyEntry<T>>): FuzzyIndex<T> {
  const indexed = entries.map(indexEntry)
  return {
    entries,
    indexed,
    fzf: new Fzf(indexed, {
      casing: 'case-insensitive',
      limit: 200,
      selector: (item) => item.haystack,
    }),
  }
}

function tierFor<T>(item: IndexedEntry<T>, query: string): number {
  if (item.terms.includes(query)) return TIER_EXACT
  if (item.terms.some((term) => term.startsWith(query))) return TIER_LABEL_PREFIX
  if (item.words.some((word) => word.startsWith(query))) return TIER_WORD_PREFIX
  if (item.initials.startsWith(query)) return TIER_INITIALS
  if (item.haystack.split(' ').some((word) => word.startsWith(query))) return TIER_TERM_PREFIX
  if (item.haystack.includes(query)) return TIER_SUBSTRING
  return TIER_FUZZY
}

/**
 * Returns tier-ordered candidates. Callers must still require an explicit
 * confirmation: an ambiguous fuzzy match is never silently accepted.
 */
export function fuzzySearch<T>(
  index: FuzzyIndex<T>,
  query: string,
  options: FuzzySearchOptions<T> = {},
): Array<FuzzyCandidate<T>> {
  const limit = options.limit ?? DEFAULT_LIMIT
  const term = normalizeTerm(query)
  const allowed = options.filter
  const contextRank = options.rank

  const weight = (entry: FuzzyEntry<T>): number => (entry.boost ?? 0) + (contextRank?.(entry) ?? 0)

  if (!term) {
    return index.indexed
      .filter((item) => !allowed || allowed(item.entry))
      .map((item) => ({ entry: item.entry, tier: TIER_FUZZY, score: weight(item.entry) }))
      .sort((a, b) => b.score - a.score || a.entry.label.localeCompare(b.entry.label))
      .slice(0, limit)
  }

  const compact = term.replace(/ /g, '')
  const matched = new Map<string, FuzzyCandidate<T>>()

  const consider = (item: IndexedEntry<T>, fuzzyScore: number): void => {
    if (allowed && !allowed(item.entry)) return
    const tier = Math.min(tierFor(item, term), tierFor(item, compact))
    const existing = matched.get(item.entry.id)
    const score = fuzzyScore + weight(item.entry) * 10
    if (!existing || tier < existing.tier || (tier === existing.tier && score > existing.score)) {
      matched.set(item.entry.id, { entry: item.entry, tier, score })
    }
  }

  for (const item of index.indexed) {
    if (tierFor(item, term) < TIER_FUZZY || tierFor(item, compact) < TIER_FUZZY) consider(item, 0)
  }
  for (const hit of index.fzf.find(compact)) consider(hit.item, hit.score)

  return [...matched.values()]
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        b.score - a.score ||
        a.entry.label.length - b.entry.label.length ||
        a.entry.label.localeCompare(b.entry.label),
    )
    .slice(0, limit)
}

/** Convenience wrapper for callers that only want the payloads. */
export function fuzzyValues<T>(index: FuzzyIndex<T>, query: string, options: FuzzySearchOptions<T> = {}): T[] {
  return fuzzySearch(index, query, options).map((candidate) => candidate.entry.value)
}
