import { mount, unmount } from 'svelte'
import { beforeEach, expect, test } from 'vitest'
import FocusPanel from '../src/lib/FocusPanel.svelte'
import TechnologyBoard from '../src/lib/TechnologyBoard.svelte'
import {
  parseTechnologyPrerequisites,
  technologyColumns,
  technologyPrereqCount,
  technologyRelation,
  type TechnologyRelation,
} from '../src/lib/technology'
import type { SearchableCard } from '../src/server/categories'

function tech(id: string, name: string, techType: string, prerequisites: string): SearchableCard {
  return {
    id,
    name,
    type: 'technology',
    factionId: '',
    techType,
    unit: '',
    prerequisites,
    effect: `${name} effect`,
    version: 'base game',
    searchText: name,
  }
}

function action(id: string, name: string): SearchableCard {
  return {
    id,
    name,
    type: 'action',
    quantity: '1',
    timing: 'Action',
    effect: `${name} effect`,
    version: 'base game',
    searchText: name,
  }
}

const SELECTED_ID = 'blue-2'

const cards: SearchableCard[] = [
  tech('blue-0', 'Antimass Deflectors', 'blue', '[]'),
  tech('green-0', 'Neural Motivator', 'green', '[]'),
  tech('blue-1', 'Gravity Drive', 'blue', '[blue]'),
  tech('blue-2', 'Fleet Logistics', 'blue', '[blue,blue]'),
  tech('red-2', 'Magen Defense Grid', 'red', '[red,red]'),
  tech('blue-3', 'Light/Wave Deflector', 'blue', '[blue,blue,blue]'),
  tech('green-3', 'X-89 Bacterial Weapon', 'green', '[green,green,green]'),
]

const selected = cards.find((card) => card.id === SELECTED_ID)

let instance: Record<string, unknown> | null = null

function renderComponent(component: unknown, props: Record<string, unknown> = {}): HTMLElement {
  const target = document.createElement('div')
  document.body.appendChild(target)
  // @ts-expect-error component typing without generated types
  instance = mount(component, { target, props })
  return target
}

beforeEach(() => {
  if (instance) unmount(instance as never)
  instance = null
  document.body.innerHTML = ''
})

test('prerequisite parser keeps repeated color tokens and drops unknown ones', () => {
  expect(parseTechnologyPrerequisites('')).toEqual([])
  expect(parseTechnologyPrerequisites('[]')).toEqual([])
  expect(parseTechnologyPrerequisites('[blue,blue]')).toEqual(['blue', 'blue'])
  expect(parseTechnologyPrerequisites('[green,yellow,red]')).toEqual(['green', 'yellow', 'red'])
  expect(parseTechnologyPrerequisites('[blue,unknown,red]')).toEqual(['blue', 'red'])
})

test('technologyRelation marks selected, prerequisites, dependents, and muted unrelated techs', () => {
  const expected: Array<[SearchableCard, TechnologyRelation]> = [
    [cards[0], 'candidate'],
    [cards[1], 'muted'],
    [cards[2], 'candidate'],
    [cards[3], 'selected'],
    [cards[4], 'muted'],
    [cards[5], 'dependent'],
    [cards[6], 'muted'],
  ]

  for (const [card, relation] of expected) {
    expect(technologyRelation(card, selected)).toBe(relation)
  }

  for (const card of cards) {
    expect(technologyRelation(card, undefined)).toBe('normal')
  }
})

test('technologyPrereqCount counts parsed prerequisites only for technologies', () => {
  expect(technologyPrereqCount(cards[5])).toBe(3)
  expect(technologyPrereqCount(action('action-0', 'Flank Speed'))).toBe(0)
})

test('kanban columns group by prerequisite count with every technology exactly once', () => {
  const columns = technologyColumns([...cards, action('action-0', 'Flank Speed')], SELECTED_ID)

  expect(columns.map((column) => column.prereqCount)).toEqual([0, 1, 2, 3])
  expect(columns.flatMap((column) => column.technologies.map((card) => card.id))).toEqual([
    'blue-0',
    'green-0',
    'blue-1',
    'blue-2',
    'red-2',
    'blue-3',
    'green-3',
  ])
  expect(columns.every((column) => column.technologies.every((card) => card.type === 'technology'))).toBe(true)

  const columnZero = columns[0].technologies.map((card) => card.id)
  expect(columnZero.indexOf('blue-0')).toBeLessThan(columnZero.indexOf('green-0'))
  const columnThree = columns[3].technologies.map((card) => card.id)
  expect(columnThree.indexOf('blue-3')).toBeLessThan(columnThree.indexOf('green-3'))
})

test('board renders one kanban column per prerequisite count with each technology once', () => {
  renderComponent(TechnologyBoard, {
    cards,
    selectedId: SELECTED_ID,
    onSelect: () => {},
  })

  const columns = Array.from(document.querySelectorAll('section.tech-column'))
  expect(columns.map((column) => column.getAttribute('aria-label'))).toEqual([
    '0 prerequisite technologies',
    '1 prerequisite technologies',
    '2 prerequisite technologies',
    '3 prerequisite technologies',
  ])

  const titles = Array.from(document.querySelectorAll('.record-card__title')).map((el) => el.textContent?.trim())
  expect(titles).toHaveLength(cards.length)
  expect(new Set(titles).size).toBe(cards.length)
  for (const card of cards) {
    expect(titles).toContain(card.name)
  }
})

test('emphasis states are distinguishable in the DOM without relying on color alone', () => {
  renderComponent(TechnologyBoard, {
    cards,
    selectedId: SELECTED_ID,
    onSelect: () => {},
  })

  const buttonFor = (name: string) =>
    Array.from(document.querySelectorAll('.record-card')).find((card) => card.textContent?.includes(name))?.querySelector('button')

  const selectedButton = buttonFor('Fleet Logistics')
  expect(selectedButton?.getAttribute('aria-pressed')).toBe('true')
  expect(selectedButton?.closest('.record-card')?.classList.contains('record-card--selected')).toBe(true)

  const candidateCard = buttonFor('Antimass Deflectors')?.closest('.record-card')
  expect(candidateCard?.textContent).toContain('prereq match')
  expect(candidateCard?.classList.contains('record-card--muted')).toBe(false)

  const dependentCard = buttonFor('Light/Wave Deflector')?.closest('.record-card')
  expect(dependentCard?.textContent).toContain('unlocks')
  expect(dependentCard?.classList.contains('record-card--muted')).toBe(false)

  const mutedCard = buttonFor('Neural Motivator')?.closest('.record-card')
  expect(mutedCard?.classList.contains('record-card--muted')).toBe(true)
  expect(mutedCard?.querySelector('button')?.getAttribute('aria-pressed')).toBe('false')

  const context = document.querySelector('.tech-board__context')
  expect(context?.textContent).toContain('Fleet Logistics')
})

test('kanban columns are top aligned after mount', () => {
  const wrapper = document.createElement('div')
  wrapper.style.width = '2000px'
  document.body.appendChild(wrapper)
  const target = document.createElement('div')
  wrapper.appendChild(target)
  instance = mount(TechnologyBoard, { target, props: { cards, selectedId: SELECTED_ID, onSelect: () => {} } })

  const columnsGrid = wrapper.querySelector<HTMLElement>('.tech-board__columns')
  expect(columnsGrid).not.toBeNull()
  expect(getComputedStyle(columnsGrid as HTMLElement).alignItems).toBe('start')

  const columns = Array.from(wrapper.querySelectorAll<HTMLElement>('section.tech-column'))
  expect(columns.length).toBeGreaterThan(1)
  const tops = columns.map((column) => column.offsetTop)
  expect(new Set(tops).size).toBe(1)

  const headers = columns.map((column) => column.querySelector('header'))
  expect(new Set(headers.map((header) => header?.offsetTop)).size).toBe(1)
})

test('prerequisite icons render stacked vertically inside each card footer', () => {
  renderComponent(TechnologyBoard, {
    cards,
    selectedId: SELECTED_ID,
    onSelect: () => {},
  })

  const prereqStacks = Array.from(document.querySelectorAll<HTMLElement>('.record-card__prereqs'))
  expect(prereqStacks.length).toBeGreaterThan(0)

  const byCardName = (stack: HTMLElement) =>
    stack.closest('.record-card')?.querySelector('.record-card__title')?.textContent?.trim()

  const gravityDrive = prereqStacks.find((stack) => byCardName(stack) === 'Gravity Drive')
  const lightWave = prereqStacks.find((stack) => byCardName(stack) === 'Light/Wave Deflector')
  expect(gravityDrive).toBeDefined()
  expect(lightWave).toBeDefined()

  expect(gravityDrive?.querySelectorAll('img')).toHaveLength(1)
  const lightWaveIcons = Array.from(lightWave?.querySelectorAll('img') ?? [])
  expect(lightWaveIcons.map((icon) => icon.getAttribute('alt'))).toEqual(['blue', 'blue', 'blue'])

  expect(getComputedStyle(lightWave as HTMLElement).display).toBe('grid')
  const tops = lightWaveIcons.map((icon) => icon.offsetTop)
  const lefts = new Set(lightWaveIcons.map((icon) => icon.offsetLeft))
  for (let i = 1; i < tops.length; i += 1) {
    expect(tops[i]).toBeGreaterThan(tops[i - 1])
  }
  expect(lefts.size).toBe(1)
})

test('kanban grid collapses to a single readable column at narrow widths', () => {
  const wrapper = document.createElement('div')
  document.body.appendChild(wrapper)
  const target = document.createElement('div')
  wrapper.appendChild(target)
  instance = mount(TechnologyBoard, { target, props: { cards, selectedId: '', onSelect: () => {} } })

  const grid = wrapper.querySelector<HTMLElement>('.tech-board__columns')
  expect(grid).not.toBeNull()

  const trackCount = () => getComputedStyle(grid as HTMLElement).gridTemplateColumns.trim().split(/\s+/).length

  wrapper.style.width = '200px'
  expect(trackCount()).toBe(1)

  wrapper.style.width = '700px'
  expect(trackCount()).toBeGreaterThanOrEqual(2)
})

test('FocusPanel mounts and shows focused card content with embedded technology board', () => {
  let dismissed = false
  let picked: SearchableCard | undefined

  renderComponent(FocusPanel, {
    card: selected,
    allCards: cards,
    technologyCards: cards,
    showTechnologyBoard: true,
    onDismiss: () => {
      dismissed = true
    },
    onSelect: (card: SearchableCard) => {
      picked = card
    },
  })

  const panel = document.querySelector('aside.focus-panel')
  expect(panel).not.toBeNull()
  expect(panel?.getAttribute('aria-label')).toBe('Focused Fleet Logistics')
  expect(panel?.querySelector('h2')?.textContent?.trim()).toBe('Fleet Logistics')
  expect(panel?.querySelector('code')?.textContent?.trim()).toBe(SELECTED_ID)
  expect(panel?.querySelector('section[aria-label="Technology prerequisite board"]')).not.toBeNull()
  expect(panel?.textContent).toContain('Fleet Logistics effect')

  const otherTechButton = Array.from(panel?.querySelectorAll('.record-card button') ?? []).find((button) =>
    button.textContent?.includes('Gravity Drive'),
  )
  otherTechButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  expect(picked?.id).toBe('blue-1')

  const dismissButton = panel?.querySelector<HTMLButtonElement>('button.focus-panel__close')
  expect(dismissButton?.getAttribute('aria-label')).toBe('Dismiss focused card')
  dismissButton?.click()
  expect(dismissed).toBe(true)
})

test('FocusPanel omits the technology board for non-technology cards', () => {
  renderComponent(FocusPanel, {
    card: action('action-0', 'Flank Speed'),
    allCards: cards,
    technologyCards: cards,
    showTechnologyBoard: true,
    onDismiss: () => {},
    onSelect: () => {},
  })

  const panel = document.querySelector('aside.focus-panel')
  expect(panel).not.toBeNull()
  expect(panel?.getAttribute('aria-label')).toBe('Focused Flank Speed')
  expect(panel?.querySelector('section[aria-label="Technology prerequisite board"]')).toBeNull()
})

test('FocusPanel renders nothing when no card is focused and unmounts cleanly', () => {
  renderComponent(FocusPanel, {
    card: undefined,
    allCards: cards,
    technologyCards: cards,
    onDismiss: () => {},
    onSelect: () => {},
  })

  expect(document.querySelector('aside.focus-panel')).toBeNull()

  renderComponent(FocusPanel, {
    card: selected,
    allCards: cards,
    technologyCards: cards,
    onDismiss: () => {},
    onSelect: () => {},
  })
  expect(document.querySelector('aside.focus-panel')).not.toBeNull()
})
