import { expect, test } from 'vitest'

import { createFuzzyIndex, fuzzySearch, normalizeTerm } from '../src/lib/fuzzy'

test('runs in a real browser environment', () => {
  expect(typeof document).toBe('object')
  expect(document.body).toBeDefined()
})

test('imports and exercises the shared fuzzy module', () => {
  expect(normalizeTerm("Ragh's  Call!")).toBe('raghs call')

  const index = createFuzzyIndex([
    { id: 'sol', label: 'Federation of Sol', value: 'sol' },
    { id: 'hacan', label: 'Emirates of Hacan', value: 'hacan' },
  ])
  const results = fuzzySearch(index, 'federation')
  expect(results.length).toBeGreaterThan(0)
  expect(results[0]?.entry.id).toBe('sol')
})
