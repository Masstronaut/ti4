import { flushSync, mount, unmount } from 'svelte'
import { beforeEach, describe, expect, test } from 'vitest'
import { applyMutation, applyMutations } from '../src/lib/session/mutations'
import { createPlayer, createSession } from '../src/lib/session/schema'
import { sessionStore } from '../src/lib/session/store.svelte'
import type { ComponentInstance, GameSession } from '../src/lib/session/types'
import { COMPONENT_DEFINITIONS, getFactionSetupComponentInstances } from '../src/lib/game/effectData'
import { GAME_EVENTS } from '../src/lib/game/events'
import {
  getReminders,
  getTransitionMutations,
  reverseMutation,
  searchReminderCatalog,
  type Reminder,
  type ReminderGroups,
} from '../src/lib/game/reminders'
import { getScenario, SCENARIOS, searchScenarios, type ScenarioDefinition } from '../src/lib/game/scenarios'
import NowPage from '../src/routes/now/+page.svelte'

const SAAR_SETUP_IDS = [
  'saar-scavenge',
  'saar-nomadic',
  'saar-floating-factory-i',
  'saar-captain-mendosa',
  'saar-rowl-sarrig',
  'saar-gurno-aggero',
  'saar-scavenger-zeta',
  'saar-son-of-ragh',
  'saar-deorbit-barrage',
]

function makeSession(patch: { factionId?: string; technologies?: string[]; components?: ComponentInstance[]; scored?: string[] } = {}): GameSession {
  const local = createPlayer({
    id: 'p1',
    name: 'Local',
    factionId: patch.factionId ?? 'saar',
    isLocal: true,
    technologyIds: patch.technologies ?? [],
    technologyKnowledge: 'complete',
    components: patch.components ?? [],
    scoredObjectiveIds: patch.scored ?? [],
  })
  const rival = createPlayer({ id: 'p2', name: 'Rival', factionId: 'hacan' })
  const session = createSession({ name: 'Reminder test', players: [local, rival] })
  session.round = 3
  session.phase = 'action'
  session.activePlayerId = 'p1'
  return session
}

function own(session: GameSession, componentId: string, patch: Partial<ComponentInstance> = {}): GameSession {
  return applyMutation(session, {
    kind: 'ADD_COMPONENT',
    playerId: 'p1',
    component: { componentId, owned: true, provenance: 'setup', ...patch },
  }).session
}

function addTechnology(session: GameSession, technologyId: string): GameSession {
  return applyMutation(session, { kind: 'ADD_TECHNOLOGY', playerId: 'p1', technologyId }).session
}

function placeDock(session: GameSession, q: number, r: number, planetId?: string, count = 1): GameSession {
  return applyMutation(session, { kind: 'PLACE_UNITS', position: { q, r }, planetId, unitKey: 'space dock', ownerId: 'p1', count }).session
}

function groupNames(groups: ReminderGroups): string[] {
  return [...groups.availableNow, ...groups.ownedUnavailable, ...groups.youCouldAcquire].map((reminder) => reminder.component.name)
}

function findReminder(reminders: Reminder[], componentName: string): Reminder | undefined {
  return reminders.find((reminder) => reminder.component.name === componentName)
}

function resolveScenario(id: ScenarioDefinition | string): ScenarioDefinition {
  const resolved = typeof id === 'string' ? getScenario(id) : id
  expect(resolved, `scenario ${String(id)}`).toBeTruthy()
  return resolved!
}

function persistentState(session: GameSession): string {
  return JSON.stringify({ ...session, log: [], updatedAt: '' })
}

let instance: Record<string, unknown> | null = null

function mountNowPage(): HTMLElement {
  const target = document.createElement('div')
  document.body.appendChild(target)
  instance = mount(NowPage as never, { target }) as never
  flushSync()
  return target
}

function chipButton(root: HTMLElement, label: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('button.chip')).find((chip) => chip.textContent?.trim() === label)
}

function reminderArticles(): HTMLElement[] {
  return Array.from(document.querySelectorAll('article.reminder'))
}

function articleButton(article: HTMLElement, label: string): HTMLButtonElement | undefined {
  return Array.from(article.querySelectorAll('button')).find((button) => button.textContent?.trim() === label)
}

function summaryTexts(): string[] {
  return Array.from(document.querySelectorAll('summary')).map((summary) => summary.textContent?.replace(/\s+/g, ' ').trim() ?? '')
}

beforeEach(() => {
  if (instance) unmount(instance as never)
  instance = null
  document.body.innerHTML = ''
  localStorage.clear()
})

describe('scenario mapping', () => {
  test('selecting Ground Combat surfaces Dacxive Animators with AFTER YOU WIN timing leading', () => {
    const session = makeSession({ technologies: ['dacxive-animators'] })
    const ground = getReminders(session, 'ground-combat')
    const dacxive = findReminder(ground.availableNow, 'Dacxive Animators')
    expect(dacxive, 'Dacxive Animators in Ground Combat available now').toBeTruthy()
    expect(dacxive!.timing).toBe('AFTER YOU WIN A GROUND COMBAT')
    expect(dacxive!.timing.startsWith('AFTER YOU WIN')).toBe(true)
    expect(dacxive!.displayText.toLowerCase()).toContain('infantry')
    expect(findReminder(getReminders(session, 'won-ground-combat').availableNow, 'Dacxive Animators')).toBeTruthy()
  })

  test('common scenarios resolve deterministically with complete group shapes', () => {
    const session = makeSession({
      technologies: [
        'saar-chaos-mapping',
        'saar-floating-factory-ii',
        'dacxive-animators',
        'sarween-tools',
        'scanlink-drone-network',
        'antimass-deflectors',
        'plasma-scoring',
        'magen-defense-grid',
        'biostims',
        'predictive-intelligence',
        'dark-energy-tap',
      ],
      components: SAAR_SETUP_IDS.filter((id) => !['saar-floating-factory-i'].includes(id)).map((id) => ({ componentId: id, owned: true })),
    })
    for (const scenario of SCENARIOS) {
      const first = getReminders(session, scenario.id)
      const second = getReminders(session, scenario.id)
      expect(first.scenario.id).toBe(scenario.id)
      expect(JSON.stringify(first)).toBe(JSON.stringify(second))
      for (const group of [first.availableNow, first.ownedUnavailable, first.youCouldAcquire]) {
        expect(Array.isArray(group), `${scenario.id} group`).toBe(true)
      }
      expect(getReminders(session, resolveScenario(scenario.id)).scenario.id).toBe(scenario.id)
    }
  })

  test('every catalog effect trigger maps to a launcher scenario and every scenario event is canonical', () => {
    const mappedEvents = new Set(SCENARIOS.flatMap((scenario) => scenario.events))
    const unmapped: string[] = []
    for (const component of COMPONENT_DEFINITIONS) {
      for (const componentEffect of component.effects) {
        if (!mappedEvents.has(componentEffect.trigger)) unmapped.push(`${component.id}:${componentEffect.id}:${componentEffect.trigger}`)
      }
    }
    expect(unmapped).toEqual([])

    const unknownEvents: string[] = []
    for (const scenario of SCENARIOS) {
      for (const event of scenario.events) {
        if (!GAME_EVENTS.includes(event)) unknownEvents.push(`${scenario.id}:${event}`)
      }
    }
    expect(unknownEvents).toEqual([])

    const ids = SCENARIOS.map((scenario) => scenario.id)
    expect(new Set(ids).size).toBe(SCENARIOS.length)
    for (const id of ids) expect(getScenario(id)?.id).toBe(id)
    expect(searchScenarios('')).toHaveLength(SCENARIOS.length)
  })
})

describe('participant filtering', () => {
  test('Captain Mendosa appears when another player activates while Scavenge stays local', () => {
    const session = makeSession({
      components: [{ componentId: 'saar-captain-mendosa', owned: true, readyState: 'ready', unlockState: 'unlocked' }],
    })
    const anotherActivation = getReminders(session, 'another-activates-system')
    const mendosa = findReminder(anotherActivation.availableNow, 'Captain Mendosa')
    expect(mendosa).toBeTruthy()
    expect(mendosa!.timing).toBe('WHEN ANY PLAYER ACTIVATES A SYSTEM')
    expect(groupNames(anotherActivation)).not.toContain('Scavenge')

    const control = getReminders(session, 'take-control-planet')
    expect(groupNames(control)).toContain('Scavenge')
    expect(findReminder(control.availableNow, 'Scavenge')!.timing).toBe('AFTER YOU GAIN CONTROL OF A PLANET')
  })

  test('other-player combat drops local-only effects yet keeps user-check reminders usable', () => {
    const session = makeSession({
      technologies: ['gravity-drive'],
      components: [
        { componentId: 'saar-son-of-ragh', owned: true },
        { componentId: 'saar-raghs-call', owned: true },
      ],
    })
    const otherGround = getReminders(session, 'other-ground-combat')
    expect(groupNames(otherGround)).not.toContain("Ragh's Call")
    const sonOfRagh = findReminder(otherGround.availableNow, 'Son of Ragh')
    expect(sonOfRagh).toBeTruthy()
    expect(sonOfRagh!.userChecks.join(' ')).toMatch(/Son of Ragh/)
    expect(sonOfRagh!.actions).toHaveLength(0)

    const anotherActivation = getReminders(session, 'another-activates-system')
    expect(groupNames(anotherActivation)).not.toContain('Gravity Drive')
  })
})

describe('result grouping and ordering', () => {
  test('available, unavailable, and acquirable groups separate cleanly with reflected state', () => {
    let session = makeSession({
      technologies: ['dacxive-animators'],
      components: [
        { componentId: 'magen-defense-grid', owned: true, readyState: 'exhausted' },
        { componentId: 'saar-raghs-call', owned: true },
      ],
    })
    const ground = getReminders(session, 'ground-combat')
    const availableNames = ground.availableNow.map((reminder) => reminder.component.name)
    expect(availableNames).toContain('Dacxive Animators')
    expect(availableNames).toContain("Ragh's Call")
    expect(availableNames).toContain('Son of Ragh')

    expect(ground.ownedUnavailable.map((reminder) => reminder.component.name)).toEqual(['Magen Defense Grid'])
    const magen = ground.ownedUnavailable[0]
    expect(magen.availability).toMatch(/Exhausted/)
    expect(magen.actions[0]?.label).toBe('Ready')

    const duranium = ground.youCouldAcquire.find((reminder) => reminder.component.name === 'Duranium Armor')
    expect(duranium).toBeTruthy()
    expect(duranium!.acquisition).toMatch(/Prerequisites: red, red/)
    expect(duranium!.availability).toBe('Not owned yet.')

    const groupOverlap = availableNames.filter((name) => ground.ownedUnavailable.some((reminder) => reminder.component.name === name))
    expect(groupOverlap).toEqual([])

    expect(getReminders(session, 'produce-units').youCouldAcquire.map((reminder) => reminder.component.name)).toContain('Sarween Tools')
    session = addTechnology(session, 'sarween-tools')
    const producing = getReminders(session, 'produce-units')
    expect(findReminder(producing.availableNow, 'Sarween Tools')).toBeTruthy()
    expect(producing.youCouldAcquire.map((reminder) => reminder.component.name)).not.toContain('Sarween Tools')
  })

  test('used, locked, and purged effects land in Owned but Unavailable with working recovery actions', () => {
    let session = makeSession({
      components: [
        { componentId: 'saar-gurno-aggero', owned: true, unlockState: 'locked' },
        { componentId: 'saar-chaos-mapping', owned: true, usageState: 'usedThisTurn' },
      ],
    })

    const actionWindow = getReminders(session, 'component-action')
    const gurnoLocked = findReminder(actionWindow.ownedUnavailable, 'Gurno Aggero')
    expect(gurnoLocked!.availability).toMatch(/^Locked:/)
    expect(gurnoLocked!.actions[0]?.mutation.kind).toBe('UNLOCK_COMPONENT')

    const startTurn = getReminders(session, 'start-local-turn')
    const chaosUsed = findReminder(startTurn.ownedUnavailable, 'Chaos Mapping')
    expect(chaosUsed!.availability).toMatch(/Used this turn/)
    expect(chaosUsed!.actions[0]?.label).toBe('Clear used')
    expect(findReminder(startTurn.availableNow, 'Chaos Mapping')).toBeUndefined()

    session = applyMutation(session, gurnoLocked!.actions[0].mutation).session
    const gurnoReady = findReminder(getReminders(session, 'component-action').availableNow, 'Gurno Aggero')
    expect(gurnoReady).toBeTruthy()
    expect(gurnoReady!.actions[0]?.mutation.kind).toBe('PURGE_COMPONENT')

    session = applyMutation(session, gurnoReady!.actions[0].mutation).session
    const gurnoPurged = findReminder(getReminders(session, 'component-action').ownedUnavailable, 'Gurno Aggero')
    expect(gurnoPurged!.availability).toBe('Purged.')
    expect(gurnoPurged!.actions).toHaveLength(0)
  })
})

describe('condition evaluability', () => {
  test('board-dependent requirements surface as concise user checks without demanding data entry', () => {
    const longestCheck = COMPONENT_DEFINITIONS
      .flatMap((component) => component.effects)
      .flatMap((componentEffect) => componentEffect.conditions)
      .filter((condition) => condition.evaluability === 'userCheck')
      .reduce((max, condition) => Math.max(max, condition.description.length), 0)
    expect(longestCheck).toBeLessThan(160)

    const session = makeSession({
      technologies: ['scanlink-drone-network'],
      components: [{ componentId: 'saar-floating-factory-i', owned: true }],
    })
    const scanlink = findReminder(getReminders(session, 'activate-system').availableNow, 'Scanlink Drone Network')
    expect(scanlink).toBeTruthy()
    expect(scanlink!.userChecks).toContain('Requires a planet in the activated system containing 1 or more of your units.')
    expect(scanlink!.actions).toHaveLength(0)

    const factory = findReminder(getReminders(session, 'produce-units').availableNow, 'Floating Factory I')
    expect(factory).toBeTruthy()
    expect(factory!.userChecks.join(' ')).toMatch(/blockade/i)
  })

  test('automatic conditions gate on tracked state and informational notes surface restrictions', () => {
    const exhaustedSession = makeSession({
      components: [{ componentId: 'saar-captain-mendosa', owned: true, readyState: 'exhausted', unlockState: 'unlocked' }],
    })
    const mendosaDown = findReminder(getReminders(exhaustedSession, 'activate-system').ownedUnavailable, 'Captain Mendosa')
    expect(mendosaDown).toBeTruthy()
    expect(mendosaDown!.availability).toMatch(/Exhausted/)

    const session = makeSession({
      technologies: ['antimass-deflectors'],
      components: [{ componentId: 'saar-captain-mendosa', owned: true, readyState: 'ready', unlockState: 'unlocked' }],
    })
    const antimass = findReminder(getReminders(session, 'move-ships').availableNow, 'Antimass Deflectors')
    expect(antimass).toBeTruthy()
    expect(antimass!.informational.join(' ')).toMatch(/asteroid fields/i)

    const hacan = makeSession({ factionId: 'hacan' })
    const masters = findReminder(getReminders(hacan, 'strategy-card-secondary').availableNow, 'Masters of Trade')
    expect(masters).toBeTruthy()
    expect(masters!.informational.join(' ')).toMatch(/Trade/)
  })
})

describe('state actions, history, and undo', () => {
  test('exhausting via a reminder action appends a timestamped log entry and one-step undo restores prior state exactly', () => {
    const session = makeSession({
      components: [{ componentId: 'saar-captain-mendosa', owned: true, readyState: 'ready', unlockState: 'unlocked' }],
    })
    const before = persistentState(session)
    const action = findReminder(getReminders(session, 'activate-system').availableNow, 'Captain Mendosa')!.actions[0]
    expect(action.label).toBe('Exhaust')

    const exhausted = applyMutation(session, action.mutation).session
    expect(exhausted.players[0].components[0]).toMatchObject({ componentId: 'saar-captain-mendosa', readyState: 'exhausted' })
    expect(exhausted.log).toHaveLength(1)
    expect(exhausted.log[0].kind).toBe('EXHAUST_COMPONENT')
    expect(exhausted.log[0].at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)
    expect(exhausted.log[0].summary).toContain('saar-captain-mendosa')

    const inverse = reverseMutation(action.mutation)
    expect(inverse?.kind).toBe('READY_COMPONENT')
    const restored = applyMutation(exhausted, inverse!).session
    expect(persistentState(restored)).toBe(before)
  })

  test('used-this-turn blocks re-appearance until the declared TURN_END reset, with no blanket round reset', () => {
    let session = makeSession({ components: [{ componentId: 'saar-chaos-mapping', owned: true }] })
    const use = findReminder(getReminders(session, 'start-local-turn').availableNow, 'Chaos Mapping')!.actions[0]
    expect(use.label).toBe('Mark used this turn')
    session = applyMutation(session, use.mutation).session

    expect(findReminder(getReminders(session, 'start-local-turn').availableNow, 'Chaos Mapping')).toBeUndefined()
    expect(findReminder(getReminders(session, 'start-local-turn').ownedUnavailable, 'Chaos Mapping')!.availability).toMatch(/Used this turn/)

    expect(getTransitionMutations(session, 'ROUND_END').map((mutation) => mutation.kind)).toEqual([])
    const turnEnd = getTransitionMutations(session, 'TURN_END')
    expect(turnEnd.map((mutation) => mutation.kind)).toEqual(['CLEAR_USED'])

    session = applyMutations(session, turnEnd)
    expect(findReminder(getReminders(session, 'start-local-turn').availableNow, 'Chaos Mapping')).toBeTruthy()
  })

  test('per-effect reset declarations keep Mendosa exhausted through TURN_END but ready it on COMPONENTS_READIED', () => {
    let session = makeSession({
      components: [{ componentId: 'saar-captain-mendosa', owned: true, readyState: 'ready', unlockState: 'unlocked' }],
    })
    const exhaust = findReminder(getReminders(session, 'activate-system').availableNow, 'Captain Mendosa')!.actions[0]
    session = applyMutation(session, exhaust.mutation).session

    expect(getTransitionMutations(session, 'TURN_END').map((mutation) => mutation.kind)).toEqual([])
    const readied = getTransitionMutations(session, 'COMPONENTS_READIED')
    expect(readied.map((mutation) => mutation.kind)).toEqual(['READY_COMPONENT'])

    session = applyMutations(session, readied)
    expect(findReminder(getReminders(session, 'activate-system').availableNow, 'Captain Mendosa')).toBeTruthy()
  })
})

describe('faction setup', () => {
  test('faction setup initializes abilities, leaders, breakthrough, and units with appropriate initial states', () => {
    const setup = getFactionSetupComponentInstances('saar')
    const byId = new Map(setup.map((entry) => [entry.componentId, entry]))
    for (const id of SAAR_SETUP_IDS) expect(byId.has(id), id).toBe(true)
    expect(byId.has('saar-raghs-call')).toBe(false)
    expect(byId.has('saar-chaos-mapping')).toBe(false)
    expect(setup.every((entry) => entry.owned && entry.provenance === 'setup')).toBe(true)

    expect(byId.get('saar-captain-mendosa')).toMatchObject({ readyState: 'ready', unlockState: 'unlocked' })
    expect(byId.get('saar-rowl-sarrig')).toMatchObject({ unlockState: 'locked' })
    expect(byId.get('saar-gurno-aggero')).toMatchObject({ unlockState: 'locked' })
    expect(byId.get('saar-deorbit-barrage')).toMatchObject({ readyState: 'ready', unlockState: 'locked' })
    expect(byId.get('saar-scavenge')?.readyState).toBeUndefined()
    expect(byId.get('saar-scavenge')?.unlockState).toBeUndefined()

    const session = makeSession({ components: setup })
    const control = getReminders(session, 'take-control-planet').availableNow.map((reminder) => reminder.component.name)
    expect(control).toContain('Scavenge')
    expect(control).toContain('Scavenger Zeta')
    expect(groupNames(getReminders(session, 'another-activates-system'))).toContain('Captain Mendosa')
  })
})

describe('pinned reminders', () => {
  test('pinned effects lead their timing window ahead of higher-priority unpinned effects', () => {
    const session = makeSession({
      components: [
        { componentId: 'saar-scavenger-zeta', owned: true, counters: { pinned: 1 } },
        { componentId: 'saar-scavenge', owned: true },
      ],
    })
    const control = getReminders(session, 'take-control-planet')
    expect(control.availableNow[0].component.name).toBe('Scavenger Zeta')
    expect(control.availableNow[0].pinned).toBe(true)
    const scavenge = findReminder(control.availableNow, 'Scavenge')
    expect(scavenge).toBeTruthy()
    expect(scavenge!.pinned).toBe(false)
  })
})

describe('search', () => {
  test('search spans scenarios, component names, and timing descriptions in stable order', () => {
    const gainControl = searchReminderCatalog('gain control')
    expect(gainControl[0]?.kind).toBe('scenario')
    expect(gainControl.some((result) => result.kind === 'scenario' && result.label === 'Take control of a planet')).toBe(true)
    expect(gainControl.some((result) => result.kind === 'component' && result.label === 'Scavenge')).toBe(true)
    expect(gainControl.some((result) => result.kind === 'effect' && result.label === 'Scavenge')).toBe(true)
    expect(gainControl.findIndex((result) => result.kind === 'scenario')).toBeLessThan(
      gainControl.findIndex((result) => result.kind === 'effect'),
    )

    expect(searchReminderCatalog('mendosa').some((result) => result.label === 'Captain Mendosa')).toBe(true)
    expect(searchReminderCatalog('after you win').some((result) => result.kind === 'effect' && result.label === 'Dacxive Animators')).toBe(true)
    expect(searchReminderCatalog('')).toEqual([])
  })
})

describe('provenance', () => {
  test('every structured effect preserves rules text and source provenance reachable from results', () => {
    for (const component of COMPONENT_DEFINITIONS) {
      expect(component.rulesText.length, component.id).toBeGreaterThan(20)
      expect(component.source.csv.endsWith('.csv'), component.id).toBe(true)
      expect(component.source.product.length, component.id).toBeGreaterThan(0)
    }

    const session = makeSession({
      technologies: ['dacxive-animators'],
      components: SAAR_SETUP_IDS.filter((id) => id !== 'saar-floating-factory-i').map((id) => ({ componentId: id, owned: true })),
    })
    const dacxive = findReminder(getReminders(session, 'won-ground-combat').availableNow, 'Dacxive Animators')!
    const definition = COMPONENT_DEFINITIONS.find((entry) => entry.id === 'dacxive-animators')!
    expect(dacxive.rulesText).toBe(definition.rulesText)
    expect(dacxive.source?.product).toBe('base game')
    expect(dacxive.source?.csv).toBe(definition.source.csv)

    const ground = getReminders(session, 'ground-combat')
    for (const reminder of [...ground.availableNow, ...ground.ownedUnavailable, ...ground.youCouldAcquire]) {
      expect(reminder.rulesText.length, reminder.id).toBeGreaterThan(20)
      expect(reminder.source, reminder.id).toBeTruthy()
    }
  })
})

describe('Clan of Saar coverage', () => {
  const rows: Array<[string, ScenarioDefinition | string]> = [
    ['Scavenge', 'take-control-planet'],
    ['Nomadic', 'score-objectives'],
    ['Chaos Mapping', 'start-local-turn'],
    ['Floating Factory I', 'move-ships'],
    ['Floating Factory II', 'move-ships'],
    ['Captain Mendosa', 'another-activates-system'],
    ['Scavenger Zeta', 'take-control-planet'],
    ['Son of Ragh', 'space-combat'],
    ["Ragh's Call", 'ground-combat'],
    ['Gurno Aggero', 'component-action'],
    ['Deorbit Barrage', 'component-action'],
  ]

  function saarEverything(): GameSession {
    return makeSession({
      technologies: ['saar-chaos-mapping', 'saar-floating-factory-ii'],
      components: [
        { componentId: 'saar-scavenge', owned: true },
        { componentId: 'saar-nomadic', owned: true },
        { componentId: 'saar-floating-factory-i', owned: true },
        { componentId: 'saar-captain-mendosa', owned: true, readyState: 'ready', unlockState: 'unlocked' },
        { componentId: 'saar-scavenger-zeta', owned: true },
        { componentId: 'saar-son-of-ragh', owned: true },
        { componentId: 'saar-raghs-call', owned: true },
        { componentId: 'saar-gurno-aggero', owned: true, unlockState: 'unlocked' },
        { componentId: 'saar-deorbit-barrage', owned: true, readyState: 'ready', unlockState: 'unlocked' },
      ],
    })
  }

  test.each(rows)('%s surfaces in its correct scenario', (componentName, scenarioId) => {
    const groups = getReminders(saarEverything(), resolveScenario(scenarioId))
    expect(findReminder(groups.availableNow, componentName), `${componentName} available in ${String(typeof scenarioId === 'string' ? scenarioId : scenarioId.id)}`).toBeTruthy()
  })

  test('Saar components stay out of unrelated scenarios', () => {
    const research = getReminders(saarEverything(), 'research-technology')
    expect(groupNames(research)).not.toContain('Scavenge')
    expect(groupNames(research)).not.toContain('Son of Ragh')
  })

  test('Floating Factory warns about blockades and Rowl Sarrig unlock counts space-area docks', () => {
    const factorySession = makeSession({ components: [{ componentId: 'saar-floating-factory-i', owned: true }] })
    const producing = findReminder(getReminders(factorySession, 'produce-units').availableNow, 'Floating Factory I')
    expect(producing).toBeTruthy()
    expect(producing!.userChecks.join(' ')).toMatch(/blockade/i)
    const afterCombat = findReminder(getReminders(factorySession, 'space-combat').availableNow, 'Floating Factory I')
    expect(afterCombat).toBeTruthy()
    expect(afterCombat!.userChecks.join(' ')).toMatch(/blockade/i)

    let session = makeSession({ components: [{ componentId: 'saar-rowl-sarrig', owned: true, unlockState: 'locked' }] })
    session = placeDock(session, 1, 0, 'Abyz', 2)
    const twoDocks = findReminder(getReminders(session, 'produce-units').ownedUnavailable, 'Rowl Sarrig')
    expect(twoDocks).toBeTruthy()
    expect(twoDocks!.availability).not.toMatch(/requirements are met/i)

    session = placeDock(session, 2, 0)
    const threeDocks = findReminder(getReminders(session, 'produce-units').ownedUnavailable, 'Rowl Sarrig')
    expect(threeDocks!.availability).toMatch(/Unlock requirements are met/)
    expect(threeDocks!.actions[0]?.mutation.kind).toBe('UNLOCK_COMPONENT')

    session = applyMutation(session, threeDocks!.actions[0].mutation).session
    expect(findReminder(getReminders(session, 'produce-units').availableNow, 'Rowl Sarrig')).toBeTruthy()
  })
})

describe('/now route', () => {
  function seedSession(components: Array<Partial<ComponentInstance> & { componentId: string }>, technologies: string[] = []): void {
    sessionStore.create({
      name: 'Browser game',
      players: [
        {
          id: 'p1',
          name: 'Local',
          factionId: 'saar',
          isLocal: true,
          technologyIds: technologies,
          technologyKnowledge: 'complete',
          components: components as ComponentInstance[],
          scoredObjectiveIds: [],
        },
        { id: 'p2', name: 'Rival', factionId: 'hacan' },
      ],
    })
  }

  test('launcher renders scenario chips and Ground Combat shows timing-first reminder cards', () => {
    seedSession([{ componentId: 'saar-scavenge', owned: true }], ['dacxive-animators'])
    const root = mountNowPage()

    const chips = Array.from(root.querySelectorAll('button.chip'))
    expect(chips.length).toBeGreaterThanOrEqual(10)
    expect(chips.some((chip) => chip.textContent?.includes('Ground combat'))).toBe(true)

    const groundChip = chipButton(root, 'Ground combat')
    expect(groundChip).toBeTruthy()
    groundChip!.click()
    flushSync()

    const articles = reminderArticles()
    expect(articles.length).toBeGreaterThan(0)
    const dacxiveCard = articles.find((article) => article.textContent?.includes('Dacxive Animators'))
    expect(dacxiveCard).toBeTruthy()
    const timing = dacxiveCard!.querySelector('.reminder__timing')
    const source = dacxiveCard!.querySelector('.reminder__source')
    expect(timing?.textContent).toBe('AFTER YOU WIN A GROUND COMBAT')
    expect(Boolean(timing!.compareDocumentPosition(source!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)

    const rules = dacxiveCard!.querySelector('details')
    expect(rules?.open).toBe(false)
    expect(rules?.querySelector('summary')?.textContent).toContain('Rules text')
    expect(summaryTexts().some((text) => text.startsWith('Owned, but unavailable'))).toBe(true)
    expect(summaryTexts().some((text) => text.startsWith('You could acquire'))).toBe(true)
  })

  test('exhausting Captain Mendosa through the UI mutates state, logs it, and undo restores', () => {
    seedSession([{ componentId: 'saar-captain-mendosa', owned: true, readyState: 'ready', unlockState: 'unlocked', provenance: 'setup' }])
    const root = mountNowPage()

    expect(document.querySelector('button.undo')).toBeNull()
    chipButton(root, 'Another player activates a system')!.click()
    flushSync()

    const mendosaCard = reminderArticles().find((article) => article.textContent?.includes('Captain Mendosa'))
    expect(mendosaCard).toBeTruthy()
    articleButton(mendosaCard!, 'Exhaust')!.click()
    flushSync()

    const stored = sessionStore.session!.players[0].components.find((entry) => entry.componentId === 'saar-captain-mendosa')
    expect(stored?.readyState).toBe('exhausted')
    expect(sessionStore.session!.log.some((entry) => entry.kind === 'EXHAUST_COMPONENT' && /^\d{4}-\d{2}-\d{2}T/.test(entry.at))).toBe(true)
    expect(reminderArticles().some((article) => article.textContent?.includes('Captain Mendosa'))).toBe(false)
    expect(summaryTexts().some((text) => text.includes('Owned, but unavailable (1)'))).toBe(true)

    const undo = document.querySelector('button.undo')
    expect(undo).toBeTruthy()
    undo!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    flushSync()

    const restored = sessionStore.session!.players[0].components.find((entry) => entry.componentId === 'saar-captain-mendosa')
    expect(restored?.readyState).toBe('ready')
    expect(reminderArticles().some((article) => article.textContent?.includes('Captain Mendosa'))).toBe(true)
    expect(sessionStore.canUndo).toBe(false)
    expect(document.querySelector('button.undo')).toBeNull()
  })

  test('the workflow stays usable with faction-only setup and no fleet or board input', () => {
    seedSession([])
    const root = mountNowPage()

    expect(root.querySelector('h1')?.textContent).toContain('What')
    expect(document.body.textContent).not.toContain('Set one up')
    expect(Array.from(root.querySelectorAll('input'))).toHaveLength(1)
    expect(root.querySelector<HTMLInputElement>('input')?.type).toBe('search')
    expect(Array.from(root.querySelectorAll('section [aria-live], section[aria-live="polite"]')).length).toBeGreaterThan(0)
    expect(root.querySelector('section[aria-live="polite"] h2')?.textContent).toBe('Available now')

    const chips = Array.from(root.querySelectorAll('button.chip'))
    expect(chips[0]?.getAttribute('aria-pressed')).toBe('true')
    expect(document.body.textContent).toContain('Nothing you own triggers here.')
    expect(summaryTexts().some((text) => text.startsWith('You could acquire'))).toBe(true)
  })
})
