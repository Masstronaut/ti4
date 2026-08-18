import test from 'node:test'
import assert from 'node:assert/strict'
import { applyMutation } from '../session/mutations'
import type { ComponentInstance, GameSession, PlayerState } from '../session/types'
import { COMPONENT_DEFINITIONS, getComponentDefinition, getFactionSetupComponentInstances } from './effectData'
import { GAME_EVENTS } from './events'
import { getReminders, getTransitionMutations, reverseMutation, searchReminderCatalog } from './reminders'
import { getScenario, searchScenarios } from './scenarios'

function player(patch: Partial<PlayerState> = {}): PlayerState {
  return {
    id: 'p1',
    name: 'Local',
    factionId: 'saar',
    isLocal: true,
    technologyIds: [],
    technologyKnowledge: 'complete',
    components: [],
    scoredObjectiveIds: [],
    ...patch,
  }
}

function session(local: PlayerState = player()): GameSession {
  return {
    id: 's1',
    name: 'Test',
    schemaVersion: 2,
    createdAt: '2026-08-18T00:00:00.000Z',
    updatedAt: '2026-08-18T00:00:00.000Z',
    ruleset: { prophecyOfKings: true, thundersEdge: true, twilightsFall: false, codices: [] },
    round: 1,
    phase: 'action',
    activePlayerId: local.id,
    players: [local, player({ id: 'p2', name: 'Other', factionId: 'hacan', isLocal: false })],
    map: { tiles: {} },
    decks: { exploration: [] },
    revealedObjectives: [],
    globalComponents: [],
    log: [],
  }
}

function names(group: { component: { name: string } }[]): string[] {
  return group.map((reminder) => reminder.component.name)
}

function component(componentId: string, patch: Partial<ComponentInstance> = {}): ComponentInstance {
  return { componentId, owned: true, ...patch }
}

test('canonical event taxonomy includes required MVP windows', () => {
  for (const event of ['PLANET_CONTROL_GAINED', 'SYSTEM_ACTIVATED', 'TURN_START', 'UNIT_PRODUCED', 'OBJECTIVE_SCORING', 'COMPONENTS_READIED'] as const) {
    assert.ok(GAME_EVENTS.includes(event))
  }
})

test('scenario search matches name and timing', () => {
  assert.equal(getScenario('take-control-planet')?.timing, 'After you gain control of a planet')
  assert.ok(searchScenarios('gain control').some((scenario) => scenario.id === 'take-control-planet'))
  assert.ok(searchReminderCatalog('AFTER YOU GAIN CONTROL').some((result) => result.kind === 'effect' && result.label === 'Scavenge'))
})

test('Saar take control UX shows Scavenge available now with timing first', () => {
  const result = getReminders(session(), 'take-control-planet')
  assert.equal(result.availableNow[0].component.name, 'Scavenge')
  assert.equal(result.availableNow[0].timing, 'AFTER YOU GAIN CONTROL OF A PLANET')
  assert.ok(result.availableNow[0].displayText.includes('Gain 1 trade good'))
})

test('Scavenge appears for Saar planet-control scenarios and not unrelated scenarios', () => {
  for (const scenarioId of ['take-control-planet', 'won-ground-combat', 'explore-planet']) {
    assert.ok(names(getReminders(session(), scenarioId).availableNow).includes('Scavenge'), scenarioId)
  }
  assert.ok(!names(getReminders(session(), 'research-technology').availableNow).includes('Scavenge'))
})

test('Scavenge is faction gated and does not show on another player system activation', () => {
  assert.ok(!names(getReminders(session(player({ factionId: 'hacan' })), 'take-control-planet').availableNow).includes('Scavenge'))
  assert.ok(!names(getReminders(session(), 'another-activates-system').availableNow).includes('Scavenge'))
})

test('Saar mandatory component coverage has preserved rules text and provenance', () => {
  const required = [
    'saar-scavenge',
    'saar-nomadic',
    'saar-chaos-mapping',
    'saar-floating-factory-i',
    'saar-floating-factory-ii',
    'saar-captain-mendosa',
    'saar-rowl-sarrig',
    'saar-gurno-aggero',
    'saar-scavenger-zeta',
    'saar-son-of-ragh',
    'saar-raghs-call',
    'saar-deorbit-barrage',
  ]
  for (const id of required) {
    const definition = getComponentDefinition(id)
    assert.ok(definition, id)
    assert.ok(definition.rulesText.length > 20, id)
    assert.ok(definition.source.csv.endsWith('.csv'), id)
    assert.ok(definition.effects.length > 0, id)
  }
})

test('Nomadic, Chaos Mapping, Floating Factory, Son of Ragh, Ragh Call, and Deorbit use correct windows', () => {
  const base = session(player({
    technologyIds: ['saar-chaos-mapping', 'saar-floating-factory-ii'],
    components: [
      component('saar-raghs-call'),
      component('saar-deorbit-barrage', { readyState: 'ready', unlockState: 'unlocked' }),
    ],
  }))

  assert.ok(names(getReminders(base, 'score-objectives').availableNow).includes('Nomadic'))
  assert.ok(names(getReminders(base, 'start-local-turn').availableNow).includes('Chaos Mapping'))
  assert.ok(names(getReminders(base, 'another-activates-system').availableNow).includes('Chaos Mapping'))
  assert.ok(names(getReminders(base, 'move-ships').availableNow).includes('Floating Factory I'))
  assert.ok(names(getReminders(base, 'move-ships').availableNow).includes('Floating Factory II'))
  assert.ok(names(getReminders(base, 'produce-units').availableNow).includes('Floating Factory I'))
  assert.ok(names(getReminders(base, 'space-combat').availableNow).includes('Son of Ragh'))
  assert.ok(names(getReminders(base, 'ground-combat').availableNow).includes('Ragh\'s Call'))
  assert.ok(names(getReminders(base, { id: 'component-action', name: 'Component action', timing: 'Action', description: 'Action abilities', events: ['COMPONENT_ACTION'], defaultContext: { actingSide: 'local' } }).availableNow).includes('Deorbit Barrage'))
})

test('Captain Mendosa triggers on any player activation and reflects exhausted state', () => {
  const readySession = session(player({ components: [component('saar-captain-mendosa', { readyState: 'ready', unlockState: 'unlocked' })] }))
  const anotherActivation = getReminders(readySession, 'another-activates-system')
  const mendosa = anotherActivation.availableNow.find((reminder) => reminder.component.name === 'Captain Mendosa')
  assert.ok(mendosa)
  assert.equal(mendosa.actions[0].mutation.kind, 'EXHAUST_COMPONENT')

  const exhaustedSession = session(player({ components: [component('saar-captain-mendosa', { readyState: 'exhausted', unlockState: 'unlocked' })] }))
  const unavailable = getReminders(exhaustedSession, 'activate-system').ownedUnavailable.find((reminder) => reminder.component.name === 'Captain Mendosa')
  assert.ok(unavailable)
  assert.match(unavailable.availability, /Exhausted/)
  assert.equal(unavailable.actions[0].mutation.kind, 'READY_COMPONENT')
})

test('state action applies and reverse readies Captain Mendosa', () => {
  const base = session(player({ components: [component('saar-captain-mendosa', { readyState: 'ready', unlockState: 'unlocked' })] }))
  const action = getReminders(base, 'activate-system').availableNow.find((reminder) => reminder.component.name === 'Captain Mendosa')?.actions[0]
  assert.ok(action)
  const exhausted = applyMutation(base, action.mutation).session
  assert.equal(exhausted.players[0].components.find((entry) => entry.componentId === 'saar-captain-mendosa')?.readyState, 'exhausted')
  const inverse = reverseMutation(action.mutation)
  assert.ok(inverse)
  const readied = applyMutation(exhausted, inverse).session
  assert.equal(readied.players[0].components.find((entry) => entry.componentId === 'saar-captain-mendosa')?.readyState, 'ready')
})

test('effects return after explicit reset event only', () => {
  const base = session(player({
    technologyIds: ['saar-chaos-mapping'],
    components: [
      component('saar-chaos-mapping', { usageState: 'usedThisTurn' }),
      component('saar-captain-mendosa', { readyState: 'exhausted', unlockState: 'unlocked' }),
    ],
  }))
  assert.ok(names(getReminders(base, 'start-local-turn').ownedUnavailable).includes('Chaos Mapping'))
  assert.deepEqual(getTransitionMutations(base, 'ROUND_END').map((mutation) => mutation.kind), [])
  assert.deepEqual(getTransitionMutations(base, 'TURN_END').map((mutation) => mutation.kind), ['CLEAR_USED'])
  assert.deepEqual(getTransitionMutations(base, 'COMPONENTS_READIED').map((mutation) => mutation.kind), ['READY_COMPONENT'])
})

test('Rowl Sarrig locked state, unlock action, and space-area docks count', () => {
  const base = session(player({ components: [component('saar-rowl-sarrig', { unlockState: 'locked' })] }))
  base.map.tiles['0,0'] = { position: { q: 0, r: 0 }, knowledge: 'known', planets: [], tokens: [], spaceUnits: [{ id: 'u1', unitKey: 'space dock', ownerId: 'p1', count: 3 }] }
  const locked = getReminders(base, 'produce-units').ownedUnavailable.find((reminder) => reminder.component.name === 'Rowl Sarrig')
  assert.ok(locked)
  assert.equal(locked.actions[0].mutation.kind, 'UNLOCK_COMPONENT')
  const unlockedSession = applyMutation(base, locked.actions[0].mutation).session
  assert.ok(names(getReminders(unlockedSession, 'produce-units').availableNow).includes('Rowl Sarrig'))
})

test('Gurno Aggero unlocks from scored objectives and purges on use', () => {
  const base = session(player({
    scoredObjectiveIds: ['o1', 'o2', 'o3'],
    components: [component('saar-gurno-aggero', { unlockState: 'locked' })],
  }))
  const actionScenario = { id: 'component-action', name: 'Component action', timing: 'Action', description: 'Action abilities', events: ['COMPONENT_ACTION' as const], defaultContext: { actingSide: 'local' as const } }
  const locked = getReminders(base, actionScenario).ownedUnavailable.find((reminder) => reminder.component.name === 'Gurno Aggero')
  assert.ok(locked)
  const unlockedSession = applyMutation(base, locked.actions[0].mutation).session
  const gurno = getReminders(unlockedSession, actionScenario).availableNow.find((reminder) => reminder.component.name === 'Gurno Aggero')
  assert.ok(gurno)
  assert.equal(gurno.actions[0].mutation.kind, 'PURGE_COMPONENT')
})

test('owned, unavailable, and acquirable groups are separated and ordered', () => {
  const base = session(player({
    technologyIds: ['dacxive-animators'],
    components: [component('magen-defense-grid', { readyState: 'exhausted' }), component('saar-scavenge', { counters: { pinned: 1 } })],
  }))
  const ground = getReminders(base, 'ground-combat')
  assert.ok(names(ground.availableNow).includes('Son of Ragh'))
  assert.ok(names(ground.ownedUnavailable).includes('Magen Defense Grid'))
  assert.ok(names(ground.youCouldAcquire).includes('Duranium Armor'))

  const control = getReminders(base, 'take-control-planet')
  assert.equal(control.availableNow[0].component.name, 'Scavenge')
})

test('user-check conditions surface without requiring more state', () => {
  const result = getReminders(session(player({ technologyIds: ['scanlink-drone-network'] })), 'activate-system')
  const scanlink = result.availableNow.find((reminder) => reminder.component.name === 'Scanlink Drone Network')
  assert.ok(scanlink)
  assert.ok(scanlink.userChecks.some((check) => check.includes('planet')))
})

test('another-player context filters local-only effects but keeps any-player and another-player effects', () => {
  const base = session(player({
    technologyIds: ['gravity-drive', 'saar-chaos-mapping'],
    components: [component('saar-captain-mendosa', { readyState: 'ready', unlockState: 'unlocked' })],
  }))
  const result = getReminders(base, 'another-activates-system')
  assert.ok(names(result.availableNow).includes('Captain Mendosa'))
  assert.ok(names(result.availableNow).includes('Chaos Mapping'))
  assert.ok(!names(result.availableNow).includes('Gravity Drive'))
})

test('faction setup creates Saar setup components and representative dataset is broad', () => {
  const setup = getFactionSetupComponentInstances('saar').map((entry) => entry.componentId)
  assert.ok(setup.includes('saar-scavenge'))
  assert.ok(setup.includes('saar-floating-factory-i'))

  const factions = new Set(COMPONENT_DEFINITIONS.map((definition) => definition.factionId).filter(Boolean))
  for (const faction of ['saar', 'arborec', 'hacan', 'sol', 'xxcha']) assert.ok(factions.has(faction))
  assert.ok(COMPONENT_DEFINITIONS.length >= 45)
})
