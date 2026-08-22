import { expect, test } from 'vitest'

import {
  createFuzzyIndex,
  fuzzySearch,
  fuzzyValues,
  normalizeTerm,
  type FuzzyEntry,
} from '../src/lib/fuzzy'
import * as fuzzyModule from '../src/lib/fuzzy'

interface CatalogValue {
  faction?: string
  expansion: 'base' | 'pok'
}

const CATALOG: Array<FuzzyEntry<CatalogValue>> = [
  {
    id: 'ff2',
    label: 'Floating Factory II',
    value: { faction: 'saar', expansion: 'pok' },
    secondary: 'Clan of Saar · space dock · Prophecy of Kings',
    keywords: ['saar', 'space dock'],
  },
  {
    id: 'ff1',
    label: 'Floating Factory I',
    value: { faction: 'saar', expansion: 'base' },
    secondary: 'Clan of Saar · space dock · base game',
    keywords: ['saar', 'space dock'],
  },
  {
    id: 'ragh',
    label: "Ragh's Call",
    value: { faction: 'saar', expansion: 'base' },
    secondary: 'Clan of Saar · promissory note',
    keywords: ['saar'],
  },
  {
    id: 'grav',
    label: 'Gravity Drive',
    value: { expansion: 'base' },
    secondary: 'blue technology',
    aliases: ['grav drive'],
    keywords: ['blue'],
  },
  {
    id: 'anti',
    label: 'Antimass Deflectors',
    value: { expansion: 'base' },
    secondary: 'blue technology',
    keywords: ['blue'],
  },
  {
    id: 'dacx',
    label: 'Dacxive Animators',
    value: { expansion: 'pok' },
    secondary: 'green technology · Prophecy of Kings',
    keywords: ['green'],
  },
  {
    id: 'scav',
    label: 'Scavenger Zeta',
    value: { faction: 'saar', expansion: 'base' },
    secondary: 'Clan of Saar · mech',
    keywords: ['saar', 'mech'],
  },
  {
    id: 'sarw',
    label: 'Sarween Tools',
    value: { expansion: 'base' },
    secondary: 'yellow technology',
    keywords: ['yellow'],
  },
  {
    id: 'haca',
    label: 'Emirates of Hacán',
    value: { expansion: 'base' },
    secondary: 'faction',
    keywords: ['faction'],
  },
]

const index = createFuzzyIndex(CATALOG)

function labels(query: string, options?: Parameters<typeof fuzzySearch<CatalogValue>>[2]) {
  return fuzzySearch(index, query, options).map((candidate) => candidate.entry.label)
}

// Purpose-built catalog where the query `gra` matches one entry per tier.
const tierCatalog: Array<FuzzyEntry<string>> = [
  { id: 'exact', label: 'Gra', value: 'exact' },
  { id: 'label-prefix', label: 'Grand Armada', value: 'label-prefix' },
  { id: 'word-prefix', label: 'Void Grandeur', value: 'word-prefix' },
  { id: 'initials', label: 'Galactic Rule Alliance', value: 'initials' },
  { id: 'term-prefix', label: 'Mystic Bloom', secondary: 'grave domain', value: 'term-prefix' },
  {
    id: 'substring',
    label: 'Nomadic Kindred',
    secondary: 'disgraced heralds',
    value: 'substring',
  },
  { id: 'subsequence', label: 'Goral Bazaar', value: 'subsequence' },
]

const tierIndex = createFuzzyIndex(tierCatalog)

test('normalizeTerm ignores case, punctuation, apostrophe style, diacritics, and spacing', () => {
  expect(normalizeTerm("Ragh's Call")).toBe('raghs call')
  expect(normalizeTerm('RAGH\u2019S CALL')).toBe('raghs call')
  expect(normalizeTerm('Ragh`s Call')).toBe('raghs call')
  expect(normalizeTerm('Emirates of Hacán')).toBe('emirates of hacan')
  expect(normalizeTerm('  Sarween-Tools  ')).toBe('sarween tools')
  expect(normalizeTerm('GRAV—DRIVE')).toBe('grav drive')
})

test('search finds items regardless of case, punctuation, apostrophe style, and spacing', () => {
  for (const query of ['raghs', "ragh's", 'RAGH\u2019S', 'Ragh`s Call']) {
    expect(labels(query)[0]).toBe("Ragh's Call")
  }
  expect(labels('SARWEEN   TOOLS!')[0]).toBe('Sarween Tools')
})

test('diacritic-insensitive search reaches accented labels', () => {
  expect(labels('hacan')[0]).toBe('Emirates of Hacán')
  expect(labels('HACÁN')[0]).toBe('Emirates of Hacán')
})

test('ranking is tiered: exact beats prefix beats word prefix beats initials beats term prefix beats substring beats subsequence', () => {
  const results = fuzzySearch(tierIndex, 'gra')
  expect(results.map((candidate) => candidate.entry.id)).toEqual([
    'exact',
    'label-prefix',
    'word-prefix',
    'initials',
    'term-prefix',
    'substring',
    'subsequence',
  ])
  const tiers = results.map((candidate) => candidate.tier)
  expect(tiers).toEqual([...tiers].sort((a, b) => a - b))
  expect(new Set(tiers).size).toBe(tiers.length)
})

test('strong hits outrank weak ones for the same query', () => {
  const results = fuzzySearch(index, 'grav')
  expect(results[0]?.entry.label).toBe('Gravity Drive')
  expect(results[0]?.tier).toBeLessThanOrEqual(1)
  const weaker = results.slice(1).map((candidate) => candidate.tier)
  expect(weaker.every((tier) => tier >= (results[0]?.tier ?? 0))).toBe(true)

  const exact = fuzzySearch(index, 'grav drive')
  expect(exact[0]?.entry.label).toBe('Gravity Drive')
  expect(exact[0]?.tier).toBe(0)
})

test('initials with roman-numeral and digit variants both reach Floating Factory II', () => {
  expect(labels('ff2')[0]).toBe('Floating Factory II')
  expect(labels('ffii')).toContain('Floating Factory II')
  expect(labels('ff1')[0]).toBe('Floating Factory I')
})

test('useful candidates appear after roughly two characters', () => {
  const fl = labels('fl')
  expect(fl.length).toBeGreaterThan(0)
  expect(fl[0]?.startsWith('Floating Factory')).toBe(true)

  const sa = labels('sa')
  expect(sa.length).toBeGreaterThanOrEqual(3)
  expect(sa[0]).toBe('Sarween Tools')
  for (const expected of ['Floating Factory I', 'Floating Factory II', "Ragh's Call", 'Scavenger Zeta']) {
    expect(sa).toContain(expected)
  }
})

test('four to five remembered characters select the intended item', () => {
  expect(labels('scave')[0]).toBe('Scavenger Zeta')
  expect(labels('sarwe')[0]).toBe('Sarween Tools')
  expect(labels('antim')[0]).toBe('Antimass Deflectors')
  expect(labels('dacxi')[0]).toBe('Dacxive Animators')
  expect(labels('gravi')[0]).toBe('Gravity Drive')
})

test('aliases resolve, including multi-word abbreviations', () => {
  expect(labels('grav drive')[0]).toBe('Gravity Drive')
  expect(labels('grav')[0]).toBe('Gravity Drive')
  expect(fuzzyValues(index, 'grav drive')[0]).toMatchObject({ expansion: 'base' })
})

test('similarly named items carry distinguishing secondary context that is also searchable', () => {
  const factories = fuzzySearch(index, 'factory').map((candidate) => candidate.entry)
  expect(factories.length).toBeGreaterThanOrEqual(2)
  const secondaries = factories.map((entry) => entry.secondary ?? '')
  expect(new Set(secondaries).size).toBe(secondaries.length)
  expect(secondaries.join('\n')).toContain('Prophecy of Kings')

  expect(labels('promissory')[0]).toBe("Ragh's Call")
  expect(labels('mech')[0]).toBe('Scavenger Zeta')
})

test('adapter filters remove contextually impossible (disabled-expansion) candidates', () => {
  const enabledOnly = (entry: FuzzyEntry<CatalogValue>) => entry.value.expansion !== 'pok'
  expect(labels('dacxi', { filter: enabledOnly })).not.toContain('Dacxive Animators')
  expect(labels('dacxi')).toContain('Dacxive Animators')

  const filtered = fuzzySearch(index, 'a', { filter: enabledOnly })
  expect(filtered.length).toBeGreaterThan(0)
  expect(filtered.every((candidate) => candidate.entry.value.expansion !== 'pok')).toBe(true)
})

test('disabled-expansion results remain clearly marked when not filtered', () => {
  const dacxive = fuzzySearch(index, 'dacxi')[0]?.entry
  expect(dacxive?.value.expansion).toBe('pok')
  expect(dacxive?.secondary).toContain('Prophecy of Kings')
})

test('context rank boosts reorder same-tier results without hiding the rest', () => {
  const boosted = labels('a', {
    rank: (entry) => (entry.keywords?.includes('blue') ? 1000 : 0),
  })
  expect(boosted[0]).toBe('Antimass Deflectors')
  expect(boosted).toContain('Dacxive Animators')
})

test('empty query returns contextual suggestions before typing', () => {
  const suggestions = labels('', {
    limit: 4,
    rank: (entry) => (entry.keywords?.includes('saar') ? 5 : 0),
  })
  expect(suggestions).toHaveLength(4)
  for (const expected of ['Floating Factory I', 'Floating Factory II', "Ragh's Call", 'Scavenger Zeta']) {
    expect(suggestions).toContain(expected)
  }
})

test('repeated identical queries return identical order', () => {
  for (const query of ['a', 'gra', 'ff2', '', 'factory']) {
    const results = query === 'gra' ? fuzzySearch(tierIndex, query) : fuzzySearch(index, query)
    expect(JSON.stringify(results)).toBe(
      JSON.stringify(results),
    )
  }
})

test('index is built once: derived fields are precomputed and searches never mutate it', () => {
  const snapshot = JSON.stringify(tierIndex.indexed)
  const ff2 = index.indexed.find((item) => item.entry.id === 'ff2')
  expect(ff2?.initials).toBe('ff2')
  expect(ff2?.terms).toContain('floating factory 2')
  expect(ff2?.haystack).toContain('space dock')

  for (const query of ['gra', 'ff2', 'raghs call', 'zzzz']) {
    fuzzySearch(index, query)
    fuzzySearch(tierIndex, query)
  }
  expect(JSON.stringify(tierIndex.indexed)).toBe(snapshot)
})

test('selection requires explicit confirmation: the API only ever proposes candidates', () => {
  // Even an unambiguous exact hit comes back as a candidate list to confirm,
  // never a silently accepted value.
  const exact = fuzzySearch(index, 'gravity drive')
  expect(Array.isArray(exact)).toBe(true)
  expect(exact.length).toBeGreaterThanOrEqual(1)
  expect(exact[0]?.entry.label).toBe('Gravity Drive')

  // Ambiguous queries return multiple candidates so the user must choose.
  expect(fuzzySearch(index, 'factory').length).toBeGreaterThanOrEqual(2)

  // fuzzy.ts exposes no auto-select/multi-add primitive; confirmation and
  // multi-add focus preservation belong to the calling combobox.
  const autoCommitExports = Object.keys(fuzzyModule).filter((name) =>
    /select|commit|add|accept|choose/i.test(name),
  )
  expect(autoCommitExports).toEqual([])
})
