import assert from 'node:assert/strict'
import { test } from 'node:test'
import { listCards, getFaction, listFactions, parseFilters } from './api'
import { normalizeExpansions } from './expansions'

test('normalizes expansion implications', () => {
  assert.deepEqual([...normalizeExpansions(['thundersEdge'])].sort(), ['codex1', 'codex2', 'codex3', 'codex4', 'thundersEdge'].sort())
  assert.deepEqual([...normalizeExpansions(['twilightsFall'])].sort(), ['codex1', 'codex2', 'codex3', 'codex4', 'thundersEdge', 'twilightsFall'].sort())
})

test('parseFilters preserves repeated and comma-separated expansion params', () => {
  const repeated = parseFilters(new URL('https://example.test/v1/cards?expansions=codex1&expansions=codex2&includeRetired=false'))
  const commaSeparated = parseFilters(new URL('https://example.test/v1/cards?expansions=codex1,codex2'))
  const mixed = parseFilters(new URL('https://example.test/v1/cards?expansions=codex1,codex2&expansions=codex3'))

  assert.deepEqual(repeated.expansions, ['codex1', 'codex2'])
  assert.equal(repeated.includeRetired, false)
  assert.deepEqual(commaSeparated.expansions, ['codex1', 'codex2'])
  assert.deepEqual(mixed.expansions, ['codex1', 'codex2', 'codex3'])
})

test('base-only filters remove PoK exploration, mechs, relics, and legendary planets', async () => {
  const result = await listCards({ expansions: [], includeRetired: false, limit: 500 })
  const cards = result.cards as Array<{ type: string; explorationType?: string; unit?: string }>

  assert.equal(cards.some((card) => card.type === 'legendary_planet'), false)
  assert.equal(cards.some((card) => card.type === 'exploration'), false)
  assert.equal(cards.some((card) => card.type === 'unit' && card.unit?.toLowerCase() === 'mech'), false)
})

test('unit category includes unit upgrade technologies', async () => {
  const result = await listCards({ category: 'unit', includeRetired: false, limit: 500 })
  const cards = result.cards as Array<{ type: string; techType?: string }>

  assert.equal(cards.some((card) => card.type === 'unit'), true)
  assert.equal(cards.some((card) => card.type === 'technology' && card.techType?.toLowerCase() === 'unit upgrade'), true)
})

test('explicit limits apply to browse requests', async () => {
  const result = await listCards({ category: 'technology', includeRetired: false, limit: 2 })

  assert.equal((result.cards as unknown[]).length, 2)
  assert.equal(result.count, 2)
})

test('omega cards get stable ids that preserve omega markers', async () => {
  const result = await listCards({ query: 'Wormhole Generator', includeRetired: false, limit: 5 })
  const omegaCard = (result.cards as Array<{ name: string; id: string }>).find((card) => card.name.includes('Ω'))

  assert.ok(omegaCard)
  assert.match(omegaCard.id, /omega/)
})

test('relic category is split from exploration category', async () => {
  const relics = await listCards({ category: 'relic', includeRetired: false, limit: 500 })
  const exploration = await listCards({ category: 'exploration', includeRetired: false, limit: 500 })

  assert.equal((relics.cards as Array<{ explorationType?: string }>).every((card) => card.explorationType?.toLowerCase() === 'relic'), true)
  assert.equal((exploration.cards as Array<{ explorationType?: string }>).every((card) => card.explorationType?.toLowerCase() !== 'relic'), true)
})

test('faction lookup returns setup plus strict faction cards', async () => {
  const result = await getFaction('hacan', { includeRetired: false })
  assert.ok(result)
  assert.equal((result.faction as { id: string }).id, 'hacan')

  const cards = result.cards as Array<{ type: string; factionId?: string; factionIds?: string[] }>
  assert.equal(cards.length > 0, true)
  assert.equal(
    cards.every((card) => card.factionId === 'hacan' || (card.type === 'plot' && card.factionIds?.includes('hacan'))),
    true
  )
})

test('twilights fall faction list switches visible factions and exposes priority order', async () => {
  const result = await listFactions({ expansions: ['twilightsFall'], includeRetired: false })
  const factions = result.factions as Array<{ version: string }>
  const priorityFactions = result.priorityFactions as Array<{ priority?: number }>

  assert.equal(factions.length > 0, true)
  assert.equal(factions.every((faction) => faction.version.toLowerCase() === 'twilights fall'), true)
  assert.equal(priorityFactions.length > 0, true)
  assert.equal(priorityFactions[0].priority !== undefined, true)
})

test('search uses category terms and limits results', async () => {
  const result = await listCards({ query: 'strategy card', includeRetired: false, limit: 30 })
  const cards = result.cards as Array<{ type: string }>

  assert.equal(cards.length <= 30, true)
  assert.equal(cards.some((card) => card.type === 'strategy'), true)
})
