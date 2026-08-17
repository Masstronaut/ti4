import assert from 'node:assert/strict'
import test from 'node:test'
import {
  parseTechnologyPrerequisites,
  technologyColumns,
  technologyRelation,
  type TechnologyRelation,
} from '../lib/technology'
import type { SearchableCard } from './categories'

function tech(id: string, name: string, techType: string, prerequisites: string): SearchableCard {
  return {
    id,
    name,
    type: 'technology',
    factionId: '',
    techType,
    unit: '',
    prerequisites,
    effect: '',
    version: 'base game',
    searchText: name,
  }
}

test('technology prerequisite parser handles empty, repeated, mixed, and unknown tokens', () => {
  assert.deepEqual(parseTechnologyPrerequisites(''), [])
  assert.deepEqual(parseTechnologyPrerequisites('[]'), [])
  assert.deepEqual(parseTechnologyPrerequisites('[blue,blue]'), ['blue', 'blue'])
  assert.deepEqual(parseTechnologyPrerequisites('[green,yellow,red]'), ['green', 'yellow', 'red'])
  assert.deepEqual(parseTechnologyPrerequisites('[blue,unknown,red]'), ['blue', 'red'])
})

test('technology kanban groups by prerequisite count and prioritizes selected relationships', () => {
  const cards = [
    tech('blue-0', 'Antimass Deflectors', 'blue', '[]'),
    tech('green-0', 'Neural Motivator', 'green', '[]'),
    tech('blue-1', 'Gravity Drive', 'blue', '[blue]'),
    tech('green-1', 'Dacxive Animators', 'green', '[green]'),
    tech('blue-2', 'Fleet Logistics', 'blue', '[blue,blue]'),
    tech('green-3', 'X-89 Bacterial Weapon', 'green', '[green,green,green]'),
    tech('blue-3', 'Light/Wave Deflector', 'blue', '[blue,blue,blue]'),
  ]

  const columns = technologyColumns(cards, 'blue-2')

  assert.deepEqual(
    columns.map((column) => column.prereqCount),
    [0, 1, 2, 3],
  )
  assert.deepEqual(
    columns[0].technologies.map((card) => card.id),
    ['blue-0', 'green-0'],
  )
  assert.deepEqual(
    columns[1].technologies.map((card) => card.id),
    ['blue-1', 'green-1'],
  )
  assert.deepEqual(
    columns[2].technologies.map((card) => card.id),
    ['blue-2'],
  )
  assert.deepEqual(
    columns[3].technologies.map((card) => card.id),
    ['blue-3', 'green-3'],
  )
})

test('technology relation model marks valid prerequisites, dependents, and muted non-matches', () => {
  const selected = tech('selected', 'Fleet Logistics', 'blue', '[blue,blue]')
  const related: Array<[SearchableCard, TechnologyRelation]> = [
    [tech('valid-prereq', 'Antimass Deflectors', 'blue', '[]'), 'candidate'],
    [tech('invalid-prereq', 'Neural Motivator', 'green', '[]'), 'muted'],
    [tech('valid-dependent', 'Light/Wave Deflector', 'blue', '[blue,blue,blue]'), 'dependent'],
    [tech('invalid-dependent', 'X-89 Bacterial Weapon', 'green', '[green,green,green]'), 'muted'],
    [selected, 'selected'],
  ]

  for (const [card, expected] of related) {
    assert.equal(technologyRelation(card, selected), expected)
  }
})
