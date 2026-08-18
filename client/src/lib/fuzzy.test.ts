import assert from 'node:assert/strict'
import test from 'node:test'
import { createFuzzyIndex, fuzzySearch, normalizeTerm, type FuzzyEntry } from './fuzzy'

interface Component {
  faction?: string
}

function entry(label: string, extra: Partial<FuzzyEntry<Component>> = {}): FuzzyEntry<Component> {
  return { id: label, label, value: {}, ...extra }
}

const CATALOG: Array<FuzzyEntry<Component>> = [
  entry('Floating Factory II', { secondary: 'Clan of Saar · unit upgrade', keywords: ['saar', 'space dock'] }),
  entry('Floating Factory I', { secondary: 'Clan of Saar · space dock', keywords: ['saar'] }),
  entry("Ragh's Call", { secondary: 'Clan of Saar · promissory note', keywords: ['saar'] }),
  entry('Gravity Drive', { secondary: 'blue technology', aliases: ['grav drive'], keywords: ['blue'] }),
  entry('Antimass Deflectors', { secondary: 'blue technology', keywords: ['blue', 'saar'] }),
  entry('Dacxive Animators', { secondary: 'green technology', keywords: ['green'] }),
  entry('Scavenger Zeta', { secondary: 'Clan of Saar · mech', keywords: ['saar', 'mech'] }),
  entry('Sarween Tools', { secondary: 'yellow technology', keywords: ['yellow'] }),
]

const index = createFuzzyIndex(CATALOG)

function labels(query: string, options?: Parameters<typeof fuzzySearch<Component>>[2]): string[] {
  return fuzzySearch(index, query, options).map((candidate) => candidate.entry.label)
}

test('normalizeTerm is insensitive to case, punctuation, apostrophe style, and diacritics', () => {
  assert.equal(normalizeTerm("Ragh's Call"), 'raghs call')
  assert.equal(normalizeTerm('RAGH\u2019S  CALL'), 'raghs call')
  assert.equal(normalizeTerm('Nekro Malleon\u00f4'), 'nekro malleono')
  assert.equal(normalizeTerm('  Sarween-Tools  '), 'sarween tools')
})

test('useful candidates appear after two characters', () => {
  const results = labels('fl')
  assert.ok(results.length > 0)
  assert.ok(results[0].startsWith('Floating Factory'))
})

test('four to five remembered characters select the intended item', () => {
  assert.equal(labels('scave')[0], 'Scavenger Zeta')
  assert.equal(labels('dacx')[0], 'Dacxive Animators')
  assert.equal(labels('sarwe')[0], 'Sarween Tools')
})

test('exact and prefix hits outrank weaker fuzzy hits', () => {
  const results = fuzzySearch(index, 'gravity drive')
  assert.equal(results[0].entry.label, 'Gravity Drive')
  assert.equal(results[0].tier, 0)
})

test('aliases and abbreviations resolve', () => {
  assert.equal(labels('grav drive')[0], 'Gravity Drive')
  assert.ok(labels('ff2').includes('Floating Factory II'))
  assert.ok(labels('ffii').includes('Floating Factory II'))
})

test('apostrophe-insensitive matching finds faction promissory notes', () => {
  assert.equal(labels('raghs')[0], "Ragh's Call")
  assert.equal(labels("ragh's")[0], "Ragh's Call")
})

test('subsequence matching still finds items with skipped characters', () => {
  assert.ok(labels('antdef').includes('Antimass Deflectors'))
})

test('keywords make every Clan of Saar component reachable by faction', () => {
  const saar = labels('saar')
  for (const expected of ['Floating Factory I', 'Floating Factory II', "Ragh's Call", 'Scavenger Zeta']) {
    assert.ok(saar.includes(expected), `${expected} should be reachable by faction keyword`)
  }
})

test('context ranking boosts the active faction without hiding other results', () => {
  const boosted = labels('a', { rank: (candidate) => (candidate.keywords?.includes('saar') ? 5 : 0) })
  assert.equal(boosted[0], 'Antimass Deflectors')
  assert.ok(boosted.includes('Dacxive Animators'))
})

test('filters remove contextually impossible candidates', () => {
  const results = labels('f', { filter: (candidate) => candidate.keywords?.includes('saar') ?? false })
  assert.ok(results.every((label) => label !== 'Sarween Tools'))
})

test('empty query returns contextual suggestions rather than nothing', () => {
  const suggestions = labels('', { limit: 3, rank: (candidate) => (candidate.keywords?.includes('saar') ? 1 : 0) })
  assert.equal(suggestions.length, 3)
  assert.ok(suggestions.some((label) => label.includes('Floating Factory') || label === 'Scavenger Zeta'))
})

test('ranking is stable across repeated identical queries', () => {
  assert.deepEqual(labels('floating'), labels('floating'))
})
