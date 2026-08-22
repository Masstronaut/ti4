import type { ComponentInstance, GameSession, PlayerState } from '../session/types'
import type { Condition, ComponentDefinition, EffectDefinition, Predicate, ReminderMutation } from './effectData'
import { COMPONENT_DEFINITIONS, getComponentDefinition } from './effectData'
import type { GameEventContext, GameEventType } from './events'
import { getScenario, SCENARIOS, searchScenarios, type ScenarioDefinition } from './scenarios'

export interface ReminderAction {
  label: string
  mutation: ReminderMutation
  inverse?: ReminderMutation
}

export interface Reminder {
  id: string
  timing: string
  component: ComponentDefinition
  effect: EffectDefinition
  rulesText: string
  source: ComponentDefinition['source']
  displayText: string
  userChecks: string[]
  informational: string[]
  availability: string
  actions: ReminderAction[]
  acquisition?: string
  pinned: boolean
}

export interface ReminderGroups {
  scenario: ScenarioDefinition
  availableNow: Reminder[]
  ownedUnavailable: Reminder[]
  youCouldAcquire: Reminder[]
}

export interface SearchResult {
  kind: 'scenario' | 'component' | 'effect'
  id: string
  label: string
  detail: string
}

type Ownership = 'owned' | 'unowned' | 'notForPlayer'

interface Evaluation {
  relevant: boolean
  available: boolean
  availability: string
  userChecks: string[]
  informational: string[]
}

function localPlayer(session: GameSession, context?: GameEventContext): PlayerState | undefined {
  return context?.localPlayerId
    ? session.players.find((player) => player.id === context.localPlayerId)
    : session.players.find((player) => player.isLocal) ?? session.players[0]
}

function componentInstance(player: PlayerState | undefined, component: ComponentDefinition): ComponentInstance | undefined {
  const existing = player?.components.find((candidate) => candidate.componentId === component.id)
  if (existing) return existing
  if (player?.technologyIds.includes(component.id)) return { componentId: component.id, owned: true, provenance: 'inferred', ...component.setup }
  if (player?.factionId === component.factionId && ['factionAbility', 'leader', 'unit', 'breakthrough'].includes(component.type)) {
    return { componentId: component.id, owned: true, provenance: 'inferred', ...component.setup }
  }
  return undefined
}

function ownership(player: PlayerState | undefined, component: ComponentDefinition): Ownership {
  if (component.factionId && component.factionId !== player?.factionId) return 'notForPlayer'
  return componentInstance(player, component)?.owned ? 'owned' : 'unowned'
}

function mergedContext(scenario: ScenarioDefinition, context?: GameEventContext): GameEventContext {
  return { ...scenario.defaultContext, ...context }
}

function actingSide(context: GameEventContext, player: PlayerState | undefined): 'local' | 'another' | 'unknown' {
  if (context.actingSide) return context.actingSide
  const actor = context.actingPlayerId ?? context.activePlayerId ?? context.playerId ?? context.winnerPlayerId ?? context.controllerPlayerId
  if (!actor || !player) return 'unknown'
  return actor === player.id ? 'local' : 'another'
}

function countSpaceDocks(session: GameSession, player: PlayerState | undefined): number {
  if (!player) return 0
  return Object.values(session.map.tiles).reduce((total, tile) => {
    const planetDocks = tile.planets.reduce((planetTotal, planet) => planetTotal + planet.units.filter((unit) => unit.ownerId === player.id && unit.unitKey === 'space dock').reduce((sum, unit) => sum + unit.count, 0), 0)
    const spaceDocks = tile.spaceUnits.filter((unit) => unit.ownerId === player.id && unit.unitKey === 'space dock').reduce((sum, unit) => sum + unit.count, 0)
    return total + planetDocks + spaceDocks
  }, 0)
}

function evalPredicate(predicate: Predicate, session: GameSession, player: PlayerState | undefined, component: ComponentDefinition, instance: ComponentInstance | undefined, context: GameEventContext): boolean | 'unknown' {
  switch (predicate.kind) {
    case 'phase':
      return !context.phase || context.phase === predicate.phase
    case 'actingSide': {
      const side = actingSide(context, player)
      return predicate.side === 'any' || side === 'unknown' || side === predicate.side
    }
    case 'producedAny':
      return context.producedUnitTypes ? context.producedUnitTypes.some((unitType) => predicate.unitTypes.includes(unitType)) : 'unknown'
    case 'scoredObjectivesAtLeast':
      return (player?.scoredObjectiveIds.length ?? 0) >= predicate.count
    case 'spaceDocksOnBoardAtLeast':
      return countSpaceDocks(session, player) >= predicate.count
    case 'componentReady':
      return (instance?.readyState ?? component.setup?.readyState ?? 'ready') === 'ready'
    case 'componentUnlocked':
      return (instance?.unlockState ?? component.setup?.unlockState ?? 'unlocked') === 'unlocked'
    case 'componentNotPurged':
      return !instance?.purged
  }
}

function isRelevancePredicate(predicate: Predicate): boolean {
  return ['phase', 'actingSide', 'producedAny'].includes(predicate.kind)
}

function evaluate(session: GameSession, player: PlayerState | undefined, component: ComponentDefinition, effect: EffectDefinition, instance: ComponentInstance | undefined, context: GameEventContext): Evaluation {
  const userChecks = effect.conditions.filter((condition) => condition.evaluability === 'userCheck').map((condition) => condition.description)
  const informational = effect.conditions.filter((condition) => condition.evaluability === 'informational').map((condition) => condition.description)
  const failed: Condition[] = []

  for (const condition of effect.conditions) {
    if (condition.evaluability !== 'automatic' || !condition.predicate) continue
    const result = evalPredicate(condition.predicate, session, player, component, instance, context)
    if (result === false) failed.push(condition)
  }

  if (failed.some((condition) => condition.predicate && isRelevancePredicate(condition.predicate))) {
    return { relevant: false, available: false, availability: 'Not relevant in this context.', userChecks, informational }
  }

  const unavailable = availabilityProblems(component, effect, instance, failed)
  return {
    relevant: true,
    available: unavailable.length === 0,
    availability: unavailable.length === 0 ? 'Available now.' : unavailable.join(' '),
    userChecks,
    informational,
  }
}

const UNLOCK_PREDICATE_KINDS = ['spaceDocksOnBoardAtLeast', 'scoredObjectivesAtLeast']
/** Already reported as Exhausted/Locked/Purged; never repeat them as condition prose. */
const STATE_PREDICATE_KINDS = ['componentReady', 'componentUnlocked', 'componentNotPurged']

function isUnlockPredicate(condition: Condition): boolean {
  return Boolean(condition.predicate && UNLOCK_PREDICATE_KINDS.includes(condition.predicate.kind))
}

function unlockRequirementsMet(component: ComponentDefinition, instance: ComponentInstance | undefined, failed: Condition[]): boolean {
  if ((instance?.unlockState ?? component.setup?.unlockState) !== 'locked') return false
  const unlockConditions = component.effects.flatMap((componentEffect) => componentEffect.conditions).filter(isUnlockPredicate)
  return unlockConditions.length > 0 && !failed.some(isUnlockPredicate)
}

function availabilityProblems(component: ComponentDefinition, effect: EffectDefinition, instance: ComponentInstance | undefined, failed: Condition[]): string[] {
  const problems: string[] = []
  if (instance?.purged) problems.push('Purged.')
  if ((instance?.unlockState ?? component.setup?.unlockState) === 'locked') problems.push(`Locked: ${component.acquisition?.requirement ?? 'unlock required'}`)
  if (unlockRequirementsMet(component, instance, failed)) problems.push('Unlock requirements are met on the tracked board.')
  if (effect.usage?.kind === 'exhaust' && (instance?.readyState ?? component.setup?.readyState ?? 'ready') === 'exhausted') problems.push('Exhausted.')
  if (effect.usage?.kind === 'oncePerTurn' && instance?.usageState === 'usedThisTurn') problems.push('Used this turn.')
  if (effect.usage?.kind === 'oncePerRound' && instance?.usageState === 'usedThisRound') problems.push('Used this round.')
  if (effect.usage?.kind === 'oncePerGame' && instance?.usageState === 'usedThisGame') problems.push('Used this game.')
  for (const condition of failed) {
    if (isUnlockPredicate(condition)) continue
    if (condition.predicate && STATE_PREDICATE_KINDS.includes(condition.predicate.kind)) continue
    problems.push(condition.description)
  }
  return problems
}

function actionFor(effect: EffectDefinition, component: ComponentDefinition, instance: ComponentInstance | undefined, player: PlayerState | undefined, available: boolean): ReminderAction[] {
  if (!player) return []
  if (!available) {
    if ((instance?.readyState ?? component.setup?.readyState) === 'exhausted') {
      return [{ label: 'Ready', mutation: { kind: 'READY_COMPONENT', playerId: player.id, componentId: component.id }, inverse: { kind: 'EXHAUST_COMPONENT', playerId: player.id, componentId: component.id } }]
    }
    if ((instance?.unlockState ?? component.setup?.unlockState) === 'locked') {
      return [{ label: 'Mark unlocked', mutation: { kind: 'UNLOCK_COMPONENT', playerId: player.id, componentId: component.id }, inverse: { kind: 'LOCK_COMPONENT', playerId: player.id, componentId: component.id } }]
    }
    if (instance?.usageState && instance.usageState !== 'available') {
      return [{ label: 'Clear used', mutation: { kind: 'CLEAR_USED', playerId: player.id, componentId: component.id } }]
    }
    return []
  }

  if (effect.usage?.kind === 'exhaust') {
    return [{ label: 'Exhaust', mutation: { kind: 'EXHAUST_COMPONENT', playerId: player.id, componentId: component.id }, inverse: { kind: 'READY_COMPONENT', playerId: player.id, componentId: component.id } }]
  }
  if (effect.usage?.kind === 'purge') {
    return [{ label: 'Purge', mutation: { kind: 'PURGE_COMPONENT', playerId: player.id, componentId: component.id } }]
  }
  if (effect.usage?.kind === 'oncePerTurn') {
    return [{ label: 'Mark used this turn', mutation: { kind: 'MARK_USED', playerId: player.id, componentId: component.id, scope: 'usedThisTurn' }, inverse: { kind: 'CLEAR_USED', playerId: player.id, componentId: component.id } }]
  }
  if (effect.usage?.kind === 'oncePerRound') {
    return [{ label: 'Mark used this round', mutation: { kind: 'MARK_USED', playerId: player.id, componentId: component.id, scope: 'usedThisRound' }, inverse: { kind: 'CLEAR_USED', playerId: player.id, componentId: component.id } }]
  }
  if (effect.usage?.kind === 'oncePerGame') {
    return [{ label: 'Mark used this game', mutation: { kind: 'MARK_USED', playerId: player.id, componentId: component.id, scope: 'usedThisGame' }, inverse: { kind: 'CLEAR_USED', playerId: player.id, componentId: component.id } }]
  }
  return []
}

function acquisitionText(component: ComponentDefinition): string | undefined {
  const rule = component.acquisition
  if (!rule) return undefined
  const prereqs = rule.prerequisites?.length ? ` Prerequisites: ${rule.prerequisites.join(', ')}.` : ''
  return `${rule.requirement}${prereqs}`
}

function makeReminder(component: ComponentDefinition, effect: EffectDefinition, evaluation: Evaluation, player: PlayerState | undefined, instance: ComponentInstance | undefined): Reminder {
  return {
    id: effect.id,
    timing: effect.timing,
    component,
    effect,
    rulesText: component.rulesText,
    source: component.source,
    displayText: effect.displayText,
    userChecks: evaluation.userChecks,
    informational: evaluation.informational,
    availability: evaluation.availability,
    actions: actionFor(effect, component, instance, player, evaluation.available),
    acquisition: acquisitionText(component),
    pinned: (instance?.counters?.pinned ?? 0) > 0,
  }
}

function sortReminders(events: GameEventType[], reminders: Reminder[]): Reminder[] {
  return [...reminders].sort((a, b) => {
    const eventDelta = events.indexOf(a.effect.trigger) - events.indexOf(b.effect.trigger)
    if (eventDelta !== 0) return eventDelta
    const pinnedDelta = Number(b.pinned) - Number(a.pinned)
    if (pinnedDelta !== 0) return pinnedDelta
    return (b.effect.priority ?? 0) - (a.effect.priority ?? 0) || a.component.name.localeCompare(b.component.name)
  })
}

export function getReminders(session: GameSession, scenarioOrId: ScenarioDefinition | string, context?: GameEventContext): ReminderGroups {
  const scenario = typeof scenarioOrId === 'string' ? getScenario(scenarioOrId) : scenarioOrId
  if (!scenario) throw new Error(`Unknown scenario: ${String(scenarioOrId)}`)

  const player = localPlayer(session, context)
  const eventContext = mergedContext(scenario, { localPlayerId: player?.id, ...context })
  const availableNow: Reminder[] = []
  const ownedUnavailable: Reminder[] = []
  const youCouldAcquire: Reminder[] = []

  for (const component of COMPONENT_DEFINITIONS) {
    const owns = ownership(player, component)
    if (owns === 'notForPlayer') continue
    const instance = componentInstance(player, component)

    for (const componentEffect of component.effects) {
      if (!scenario.events.includes(componentEffect.trigger)) continue
      const evaluation = evaluate(session, player, component, componentEffect, instance, eventContext)
      if (!evaluation.relevant) continue
      const reminder = makeReminder(component, componentEffect, evaluation, player, instance)
      if (owns === 'owned' && evaluation.available) availableNow.push(reminder)
      else if (owns === 'owned') ownedUnavailable.push(reminder)
      else if (component.acquisition) youCouldAcquire.push({ ...reminder, availability: 'Not owned yet.' })
    }
  }

  return {
    scenario,
    availableNow: sortReminders(scenario.events, availableNow),
    ownedUnavailable: sortReminders(scenario.events, ownedUnavailable),
    youCouldAcquire: sortReminders(scenario.events, youCouldAcquire),
  }
}

export function getTransitionMutations(session: GameSession, event: GameEventType, context?: GameEventContext): ReminderMutation[] {
  const player = localPlayer(session, context)
  if (!player) return []
  const mutations: ReminderMutation[] = []
  for (const instance of player.components) {
    const component = getComponentDefinition(instance.componentId)
    if (!component) continue
    const shouldReset = component.effects.some((componentEffect) => componentEffect.usage?.resetOn?.includes(event))
    if (!shouldReset) continue
    if (instance.readyState === 'exhausted') mutations.push({ kind: 'READY_COMPONENT', playerId: player.id, componentId: instance.componentId })
    if (instance.usageState && instance.usageState !== 'available') mutations.push({ kind: 'CLEAR_USED', playerId: player.id, componentId: instance.componentId })
  }
  return mutations
}

export function reverseMutation(mutation: ReminderMutation): ReminderMutation | undefined {
  switch (mutation.kind) {
    case 'READY_COMPONENT':
      return { kind: 'EXHAUST_COMPONENT', playerId: mutation.playerId, componentId: mutation.componentId }
    case 'EXHAUST_COMPONENT':
      return { kind: 'READY_COMPONENT', playerId: mutation.playerId, componentId: mutation.componentId }
    case 'LOCK_COMPONENT':
      return { kind: 'UNLOCK_COMPONENT', playerId: mutation.playerId, componentId: mutation.componentId }
    case 'UNLOCK_COMPONENT':
      return { kind: 'LOCK_COMPONENT', playerId: mutation.playerId, componentId: mutation.componentId }
    case 'MARK_USED':
      return { kind: 'CLEAR_USED', playerId: mutation.playerId, componentId: mutation.componentId }
    case 'INCREMENT_COUNTER':
      return { kind: 'DECREMENT_COUNTER', playerId: mutation.playerId, componentId: mutation.componentId, counter: mutation.counter, by: mutation.by }
    case 'DECREMENT_COUNTER':
      return { kind: 'INCREMENT_COUNTER', playerId: mutation.playerId, componentId: mutation.componentId, counter: mutation.counter, by: mutation.by }
    case 'ADD_COMPONENT':
      return { kind: 'REMOVE_COMPONENT', playerId: mutation.playerId, componentId: mutation.component.componentId }
    default:
      return undefined
  }
}

export function searchReminderCatalog(query: string): SearchResult[] {
  const needle = query.trim().toLocaleLowerCase()
  if (!needle) return []
  const scenarioResults: SearchResult[] = searchScenarios(query).map((scenario) => ({ kind: 'scenario', id: scenario.id, label: scenario.name, detail: scenario.timing }))
  const componentResults: SearchResult[] = COMPONENT_DEFINITIONS
    .filter((component) => [component.name, component.rulesText, component.factionId ?? ''].some((value) => value.toLocaleLowerCase().includes(needle)))
    .map((component) => ({ kind: 'component', id: component.id, label: component.name, detail: component.rulesText }))
  const effectResults: SearchResult[] = COMPONENT_DEFINITIONS.flatMap((component) => component.effects.map((componentEffect) => ({ component, componentEffect })))
    .filter(({ componentEffect }) => [componentEffect.timing, componentEffect.displayText].some((value) => value.toLocaleLowerCase().includes(needle)))
    .map(({ component, componentEffect }) => ({ kind: 'effect', id: componentEffect.id, label: component.name, detail: componentEffect.timing }))
  return [...scenarioResults, ...componentResults, ...effectResults]
}
