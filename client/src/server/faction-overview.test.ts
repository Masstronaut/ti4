import assert from 'node:assert/strict'
import test from 'node:test'
import { factionOverview, focusedFactionId } from '../lib/factions'
import { loadCatalog } from './catalog'
import { filterVisibleCards } from './expansions'
import type { SearchableCard } from './categories'

function base(id: string, name: string): Pick<SearchableCard, 'id' | 'name' | 'version' | 'searchText'> {
  return { id, name, version: 'base game', searchText: name }
}

function unit(id: string, name: string, unitType: string, factionId = '', factionName = ''): SearchableCard {
  return {
    ...base(id, name),
    type: 'unit',
    factionId,
    factionName,
    unit: unitType,
    cost: unitType === 'infantry' ? '0.5' : '3',
    move: unitType === 'infantry' || unitType === 'mech' || unitType === 'pds' ? '' : '1',
    combat: unitType === 'carrier' ? '9' : '8',
    capacity: unitType === 'carrier' ? '4' : '',
    textAbilities: '',
    unitAbilities: '',
  } as SearchableCard
}

function upgrade(id: string, name: string, unitType: string, factionId = '', factionName = ''): SearchableCard {
  return {
    ...base(id, name),
    type: 'technology',
    factionId,
    factionName,
    techType: 'unit upgrade',
    unit: unitType,
    prerequisites: '[green,green]',
    effect: unitType === 'carrier' ? 'Cost 3, Combat 9, Move 2, Capacity 6' : 'Cost 1(x2), Combat 7',
  } as SearchableCard
}

const cards = [
  {
    ...base('leader:agent', 'Carth of Golden Sands'),
    type: 'faction_leader',
    factionId: 'hacan',
    factionName: 'The Emirates of Hacan',
    leaderType: 'agent',
    unlockCondition: '',
    abilityName: '',
    ability: 'Trade well.',
  },
  {
    ...base('leader:hero', 'Harrugh Gefhara'),
    type: 'faction_leader',
    factionId: 'hacan',
    factionName: 'The Emirates of Hacan',
    leaderType: 'hero',
    unlockCondition: '',
    abilityName: '',
    ability: 'Spend trade goods.',
  },
  {
    ...base('unit:mech', 'Pride of Kenara'),
    type: 'unit',
    factionId: 'hacan',
    factionName: 'The Emirates of Hacan',
    unit: 'mech',
    cost: '2',
    move: '',
    combat: '6',
    capacity: '',
    textAbilities: 'Trade goods matter.',
    unitAbilities: '',
  },
  {
    ...base('unit:flagship', 'Wrath of Kenara'),
    type: 'unit',
    factionId: 'hacan',
    factionName: 'The Emirates of Hacan',
    unit: 'flagship',
    cost: '8',
    move: '1',
    combat: '7(x2)',
    capacity: '3',
    textAbilities: '',
    unitAbilities: '',
  },
  {
    ...base('ability:trade', 'Masters of Trade'),
    type: 'faction_ability',
    factionId: 'hacan',
    factionName: 'The Emirates of Hacan',
    text: 'Transactions.',
    version: 'base game',
  },
  {
    ...base('tech:hacan', 'Production Biomes'),
    type: 'technology',
    factionId: 'hacan',
    factionName: 'The Emirates of Hacan',
    techType: 'green',
    unit: '',
    prerequisites: '[green,green]',
    effect: 'Gain trade goods.',
  },
  {
    ...base('breakthrough:hacan', 'Guild Ships'),
    type: 'breakthrough',
    factionId: 'hacan',
    factionName: 'The Emirates of Hacan',
    synergy: 'Trade',
    effect: 'Move goods.',
  },
  unit('unit:carrier-i', 'Carrier I', 'carrier'),
  upgrade('technology:carrier-ii', 'Carrier II', 'carrier'),
  unit('unit:infantry-i', 'Infantry I', 'infantry'),
  upgrade('technology:infantry-ii', 'Infantry II', 'infantry'),
] as SearchableCard[]

test('focusedFactionId detects single-faction ownership and ignores general cards', () => {
  assert.equal(focusedFactionId(cards[5]), 'hacan')
  assert.equal(
    focusedFactionId({
      ...base('promissory:general', 'Political Favor'),
      type: 'promissory_note',
      factionId: '',
      effect: 'General note.',
    } as SearchableCard),
    '',
  )
})

test('factionOverview lays out leaders and mech, units, and right-side faction records', () => {
  const overview = factionOverview(cards, cards[5])

  assert.ok(overview)
  assert.equal(overview.factionName, 'The Emirates of Hacan')
  assert.deepEqual(
    overview.leaders.map((card) => card.id),
    ['leader:agent', 'leader:hero'],
  )
  assert.equal(overview.mech?.id, 'unit:mech')
  assert.deepEqual(
    overview.units.map((card) => card.id),
    ['unit:flagship'],
  )
  assert.deepEqual(overview.abilities.map((card) => card.id), ['ability:trade'])
  assert.deepEqual(overview.technologies.map((card) => card.id), ['tech:hacan'])
  assert.deepEqual(overview.breakthroughs.map((card) => card.id), ['breakthrough:hacan'])
})

test('factionOverview pairs faction units with generic unit upgrades', () => {
  const overview = factionOverview(cards, cards[4])

  assert.ok(overview)
  assert.deepEqual(
    overview.unitStacks.map((stack) => [stack.unit, stack.base.id, stack.upgrade?.id]),
    [
      ['flagship', 'unit:flagship', undefined],
      ['carrier', 'unit:carrier-i', 'technology:carrier-ii'],
      ['infantry', 'unit:infantry-i', 'technology:infantry-ii'],
    ],
  )
})

test('factionOverview prefers faction unit replacements and upgrades', () => {
  const arborecCards = [
    {
      ...base('ability:arborec', 'Mitosis'),
      type: 'faction_ability',
      factionId: 'arborec',
      factionName: 'The Arborec',
      text: 'Grow infantry.',
    },
    unit('unit:infantry-i', 'Infantry I', 'infantry'),
    upgrade('technology:infantry-ii', 'Infantry II', 'infantry'),
    unit('unit:letani-warrior-i', 'Letani Warrior I', 'infantry', 'arborec', 'The Arborec'),
    upgrade('technology:letani-warrior-ii', 'Letani Warrior II', 'infantry', 'arborec', 'The Arborec'),
  ] as SearchableCard[]

  const overview = factionOverview(arborecCards, arborecCards[0])

  assert.ok(overview)
  assert.deepEqual(
    overview.unitStacks.map((stack) => [stack.unit, stack.base.id, stack.upgrade?.id]),
    [['infantry', 'unit:letani-warrior-i', 'technology:letani-warrior-ii']],
  )
})

test('factionOverview pairs faction flagship upgrades and does not invent missing base units', () => {
  const nomadCards = [
    {
      ...base('ability:nomad', 'The Company'),
      type: 'faction_ability',
      factionId: 'nomad',
      factionName: 'The Nomad',
      text: 'Commanders.',
    },
    unit('unit:memoria-i', 'Memoria I', 'flagship', 'nomad', 'The Nomad'),
    upgrade('technology:memoria-ii', 'Memoria II', 'flagship', 'nomad', 'The Nomad'),
    upgrade('technology:war-sun', 'War Sun', 'war sun'),
  ] as SearchableCard[]

  const overview = factionOverview(nomadCards, nomadCards[0])

  assert.ok(overview)
  assert.deepEqual(
    overview.unitStacks.map((stack) => [stack.unit, stack.base.id, stack.upgrade?.id]),
    [['flagship', 'unit:memoria-i', 'technology:memoria-ii']],
  )
})


test('factionOverview pairs representative real catalog unit stacks', async () => {
  const catalog = await loadCatalog()
  const visibleCards = filterVisibleCards(catalog.cards, { includeRetired: false })

  const arborecFocus = visibleCards.find((card) => card.type === 'faction_ability' && card.factionId === 'arborec')
  const argentFocus = visibleCards.find((card) => card.type === 'faction_ability' && card.factionId === 'argent')
  const nomadFocus = visibleCards.find((card) => card.type === 'faction_ability' && card.factionId === 'nomad')
  const titansFocus = visibleCards.find((card) => card.type === 'faction_ability' && card.factionId === 'titans')

  const arborec = factionOverview(visibleCards, arborecFocus)
  const argent = factionOverview(visibleCards, argentFocus)
  const nomad = factionOverview(visibleCards, nomadFocus)
  const titans = factionOverview(visibleCards, titansFocus)

  assert.ok(arborec)
  assert.ok(argent)
  assert.ok(nomad)
  assert.ok(titans)

  const arborecInfantry = arborec.unitStacks.find((stack) => stack.unit === 'infantry')
  assert.equal(arborecInfantry?.base.name, 'Letani Warrior I')
  assert.equal(arborecInfantry?.upgrade?.name, 'Letani Warrior II')

  const argentCarrier = argent.unitStacks.find((stack) => stack.unit === 'carrier')
  const argentDestroyer = argent.unitStacks.find((stack) => stack.unit === 'destroyer')
  assert.equal(argentCarrier?.base.name, 'Carrier I')
  assert.equal(argentCarrier?.upgrade?.name, 'Carrier II')
  assert.equal(argentDestroyer?.base.name, 'Strike Wing Alpha I')
  assert.equal(argentDestroyer?.upgrade?.name, 'Strike Wing Alpha II')

  const nomadFlagship = nomad.unitStacks.find((stack) => stack.unit === 'flagship')
  assert.equal(nomadFlagship?.base.name, 'Memoria I')
  assert.equal(nomadFlagship?.upgrade?.name, 'Memoria II')

  const titansPds = titans.unitStacks.find((stack) => stack.unit === 'pds')
  assert.equal(titansPds?.base.name, 'Hel-Titan I')
  assert.equal(titansPds?.upgrade?.name, 'Hel-Titan II')
})
