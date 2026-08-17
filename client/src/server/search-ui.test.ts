import assert from 'node:assert/strict'
import test from 'node:test'
import { cardSearchText, exactMatches, fuzzyMatches } from '../lib/cardSearch'
import { cardAbilityTokens, cardFactionTokens, cardSummary, cardSummaryTokens } from '../lib/lookup'
import type { SearchableCard } from './categories'

const cards = [
  {
    id: 'strategy:warfare',
    name: 'Warfare',
    type: 'strategy',
    searchText: 'strategy warfare remove a command token',
  },
  {
    id: 'action:war-machine',
    name: 'War Machine',
    type: 'action',
    searchText: 'action production unit cost',
  },
  {
    id: 'technology:antimass-deflectors',
    name: 'Antimass Deflectors',
    type: 'technology',
    searchText: 'technology blue asteroid movement',
  },
  {
    id: 'faction:l1z1x',
    name: 'L1Z1X Mindnet',
    type: 'faction_ability',
    searchText: 'faction l1z1x assimilate inheritance systems',
  },
  {
    id: 'technology:super-dreadnought',
    name: 'Super Dreadnought II',
    type: 'technology',
    searchText: 'unit upgrade super dreadnought sustain damage bombardment',
  },
] as SearchableCard[]

test('search UI separates exact substring hits from fuzzy hits', () => {
  const exact = exactMatches(cards, 'warfare')
  const fuzzy = fuzzyMatches(cards, 'warfare', new Set(exact.map((card) => card.id)))
  const fuzzyTypo = fuzzyMatches(cards, 'warfere', new Set())

  assert.deepEqual(
    exact.map((card) => card.id),
    ['strategy:warfare'],
  )
  assert.equal(fuzzy.some((card) => card.id === 'strategy:warfare'), false)
  assert.equal(fuzzyTypo.some((card) => card.id === 'strategy:warfare'), true)
})

test('search UI fuzzy matches fzf-style abbreviations and digit-skipped names', () => {
  const l1z1x = fuzzyMatches(cards, 'lzx', new Set())
  const superDreadnought = fuzzyMatches(cards, 'sprd', new Set())

  assert.equal(l1z1x.some((card) => card.id === 'faction:l1z1x'), true)
  assert.equal(superDreadnought.some((card) => card.id === 'technology:super-dreadnought'), true)
})

test('promissory note summary shows ownership metadata instead of full search text', () => {
  const note = {
    id: 'promissory_note:research-agreement:jolnar:base-game',
    name: 'Research Agreement',
    factionId: 'jolnar',
    factionName: 'The Universities of Jol-Nar',
    effect: 'After the Jol-Nar player researches a technology that is not a faction technology: Gain that technology.',
    version: 'base game',
    type: 'promissory_note',
    searchText:
      'promissory note Research Agreement jolnar The Universities of Jol-Nar After the Jol-Nar player researches a technology that is not a faction technology: Gain that technology. base game',
  } as SearchableCard

  assert.equal(cardSummary(note), 'The Universities of Jol-Nar')
})

test('component card summaries expose icon tokens with original labels', () => {
  const technology = {
    id: 'technology:neural-motivator',
    name: 'Neural Motivator',
    factionId: 'hacan',
    factionName: 'The Emirates of Hacan',
    techType: 'green',
    unit: '',
    prerequisites: '[green,yellow]',
    effect: 'During the status phase, draw 2 action cards instead of 1.',
    version: 'base game',
    type: 'technology',
    searchText:
      'technology Neural Motivator hacan The Emirates of Hacan green [green,yellow] During the status phase, draw 2 action cards instead of 1. base game',
  } as SearchableCard

  assert.equal(cardSummary(technology), 'green · The Emirates of Hacan · [green,yellow]')
  assert.deepEqual(cardFactionTokens(technology), [{ label: 'The Emirates of Hacan', iconSrc: '/images/hacan.png' }])
  assert.deepEqual(cardSummaryTokens(technology), [{ label: 'green', iconSrc: '/images/green.png' }])
  assert.equal(cardSearchText(technology).includes('the emirates of hacan'), true)
  assert.equal(cardSearchText(technology).includes('[green,yellow]'), true)
})


test('breakthrough synergies render interchangeable color icons in the ability section', () => {
  const breakthrough = {
    id: 'breakthrough:specialist-compounds:jolnar:thunders-edge',
    name: 'Specialist Compounds',
    factionId: 'jolnar',
    factionName: 'The Universities of Jol-Nar',
    synergy: '[green,yellow]',
    effect: 'When you research technology using the Technology strategy card, you may exhaust a planet that has a technology specialty.',
    version: 'thunders edge',
    type: 'breakthrough',
    searchText: 'breakthrough jolnar The Universities of Jol-Nar Specialist Compounds [green,yellow] thunders edge',
  } as SearchableCard

  assert.deepEqual(cardFactionTokens(breakthrough), [{ label: 'The Universities of Jol-Nar', iconSrc: '/images/jolnar.png' }])
  assert.deepEqual(cardSummaryTokens(breakthrough), [])
  assert.deepEqual(cardAbilityTokens(breakthrough), [
    { label: 'green', iconSrc: '/images/green.png' },
    { label: 'interchangeable with', kind: 'loop' },
    { label: 'yellow', iconSrc: '/images/yellow.png' },
  ])
})
