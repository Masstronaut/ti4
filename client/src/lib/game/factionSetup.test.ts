import assert from 'node:assert/strict'
import test from 'node:test'
import { loadCatalog } from '../../server/catalog'
import {
  buildFactionReference,
  buildFactionSessionView,
  buildFactionSetup,
  parseHomeSystem,
  parseStartingFleet,
  parseStartingTechnologyRule,
} from './factionSetup'

const catalog = await loadCatalog()

function faction(id: string) {
  const found = catalog.factions.find((candidate) => candidate.id === id)
  assert.ok(found, `faction ${id} must exist in the catalog`)
  return found
}

test('starting fleets parse into structured counts in board order', () => {
  assert.deepEqual(parseStartingFleet('2 Carriers, 1 Cruiser, 2 Fighters, 4 Infantry, 1 Space Dock'), [
    { count: 2, unit: 'carrier' },
    { count: 1, unit: 'cruiser' },
    { count: 2, unit: 'fighter' },
    { count: 4, unit: 'infantry' },
    { count: 1, unit: 'space dock' },
  ])
})

test('home systems parse planet names with printed values', () => {
  assert.deepEqual(parseHomeSystem('Lisis II 1/0, Ragh 2/1'), [
    { name: 'Lisis II', resources: 1, influence: 0 },
    { name: 'Ragh', resources: 2, influence: 1 },
  ])
})

test('starting technology rules distinguish fixed, choice, none, special, and unspecified', () => {
  assert.deepEqual(parseStartingTechnologyRule('Antimass Deflectors'), { kind: 'fixed', names: ['Antimass Deflectors'] })
  assert.deepEqual(parseStartingTechnologyRule('None'), { kind: 'none' })
  assert.deepEqual(parseStartingTechnologyRule(''), { kind: 'unspecified' })
  assert.deepEqual(parseStartingTechnologyRule('Choose 2 of: Neural Motivator, Sarween Tools, Plasma Scoring'), {
    kind: 'choose',
    count: 2,
    names: ['Neural Motivator', 'Sarween Tools', 'Plasma Scoring'],
  })
  assert.equal(parseStartingTechnologyRule('Choose 1: of Dark Energy Tap, Antimass Deflectors').kind, 'choose')
  assert.equal(parseStartingTechnologyRule('During setup, research technology twice').kind, 'special')
  assert.equal(parseStartingTechnologyRule('Setup is done as The Firmament faction').kind, 'special')
})

test('every faction produces a validated setup with no unresolved technology names', () => {
  const problems: string[] = []
  for (const entry of catalog.factions) {
    const setup = buildFactionSetup(entry, catalog.cards)
    if (setup.unresolvedTechnologyNames.length > 0) {
      problems.push(`${entry.id}: ${setup.unresolvedTechnologyNames.join(', ')}`)
    }
  }
  assert.deepEqual(problems, [])
})

test('starting technologies resolve to canonical full technology records, not copied text', () => {
  const setup = buildFactionSetup(faction('jolnar'), catalog.cards)
  assert.equal(setup.startingTechnologyRule.kind, 'fixed')
  assert.equal(setup.startingTechnologies.length, 4)
  for (const technology of setup.startingTechnologies) {
    assert.equal(technology.type, 'technology')
    assert.ok(technology.id.startsWith('technology:'))
    assert.ok('effect' in technology && technology.effect.length > 0)
  }
})

test('choice-based setups expose full records for every option', () => {
  const setup = buildFactionSetup(faction('argent'), catalog.cards)
  assert.equal(setup.startingTechnologyRule.kind, 'choose')
  assert.equal(setup.startingTechnologyOptions.length, 3)
  assert.ok(setup.startingTechnologyOptions.every((card) => card.type === 'technology'))
})

test('Clan of Saar setup is complete and correct', () => {
  const setup = buildFactionSetup(faction('saar'), catalog.cards)
  assert.equal(setup.factionName, 'The Clan of Saar')
  assert.equal(setup.commodities, 3)
  assert.deepEqual(
    setup.startingTechnologies.map((card) => card.name),
    ['Antimass Deflectors'],
  )
  assert.deepEqual(setup.homePlanets, [
    { name: 'Lisis II', resources: 1, influence: 0 },
    { name: 'Ragh', resources: 2, influence: 1 },
  ])
  assert.deepEqual(
    setup.startingFleet.find((entry) => entry.unit === 'space dock'),
    { count: 1, unit: 'space dock' },
  )
})

test('Clan of Saar reference exposes every faction component', () => {
  const reference = buildFactionReference(faction('saar'), catalog.cards)
  assert.equal(reference.flagship?.name, 'Son of Ragh')
  assert.equal(reference.mech?.name, 'Scavenger Zeta')
  assert.ok(reference.agent?.name.startsWith('Captain Mendosa'))
  assert.ok(reference.commander?.name.startsWith('Rowl Sarrig'))
  assert.ok(reference.hero?.name.startsWith('Gurno Aggero'))
  assert.deepEqual(
    reference.abilities.map((card) => card.name).filter((name, index, all) => all.indexOf(name) === index),
    ['Chaos Mapping', 'Nomadic', 'Scavenge'],
  )
  assert.ok(reference.factionTechnologies.some((card) => card.name === 'Chaos Mapping'))
  assert.ok(reference.unitUpgrades.some((card) => card.name === 'Floating Factory II'))
  assert.ok(reference.promissoryNotes.some((card) => card.name === 'Raghs Call'))
  assert.ok(reference.breakthroughs.some((card) => card.name === 'Deorbit Barrage'))
})

test('the Floating Factory is modelled as a mobile space-area structure', () => {
  const reference = buildFactionReference(faction('saar'), catalog.cards)
  const spaceDock = reference.units.find((profile) => profile.unit === 'space dock')

  assert.ok(spaceDock, 'Clan of Saar must have a space dock profile')
  assert.equal(spaceDock.base.name, 'Floating Factory I')
  assert.equal(spaceDock.upgrade?.name, 'Floating Factory II')
  assert.equal(spaceDock.placement, 'space', 'the Floating Factory is placed in the space area, not on a planet')
  assert.equal(spaceDock.mobileStructure, true, 'the Floating Factory moves and retreats as if it were a ship')
})

test('other factions keep planet-bound space docks so the placement rule is not universal', () => {
  const sol = buildFactionReference(faction('sol'), catalog.cards)
  const spaceDock = sol.units.find((profile) => profile.unit === 'space dock')
  assert.equal(spaceDock?.placement, 'planet')
  assert.equal(spaceDock?.mobileStructure, false)
})

test('every faction gets the same complete reference layout', () => {
  for (const entry of catalog.factions) {
    const reference = buildFactionReference(entry, catalog.cards)
    assert.ok(reference.units.length > 0, `${entry.id} must expose a unit roster`)
    assert.ok(
      reference.units.every((profile) => profile.base.type === 'unit'),
      `${entry.id} unit roster must pair to real unit records`,
    )
    assert.equal(reference.setup.factionId, entry.id)
  }
})

test('faction unit rosters pair faction replacements with the right upgrade tier', () => {
  const reference = buildFactionReference(faction('saar'), catalog.cards)
  for (const profile of reference.units) {
    if (!profile.upgrade || profile.upgrade.type !== 'technology') continue
    assert.equal(profile.upgrade.unit.toLowerCase(), profile.unit)
  }
})

test('session view separates canonical starting technology from recorded acquisitions', () => {
  const reference = buildFactionReference(faction('saar'), catalog.cards)
  const [antimass] = reference.setup.startingTechnologies
  const chaosMapping = reference.factionTechnologies.find((card) => card.name === 'Chaos Mapping')
  assert.ok(chaosMapping)

  const view = buildFactionSessionView(reference, [antimass.id, chaosMapping.id], 'complete')
  assert.deepEqual(view.startingTechnologyIds, [antimass.id])
  assert.deepEqual(view.acquiredTechnologyIds, [chaosMapping.id])
  assert.deepEqual(view.missingStartingTechnologyIds, [])
})

test('partial technology knowledge never reports a starting technology as missing', () => {
  const reference = buildFactionReference(faction('saar'), catalog.cards)
  const view = buildFactionSessionView(reference, [], 'partial')
  assert.deepEqual(view.missingStartingTechnologyIds, [], 'unknown must not be read as absent')
})
