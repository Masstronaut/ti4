import type { ExplorationDeckState, ExplorationTrait } from '../session/types'
import {
  EXPLORATION_DECKS,
  EXPLORATION_OUTCOMES,
  type ExplorationCard,
  type ExplorationOutcomeDefinition,
  type ExplorationTag,
} from './explorationData'

export type ExplorationTiming = 'activate-system' | 'explore-planet' | 'tactical-action' | 'component-action'
export type ProbabilityMode = 'normal' | 'draw-two-choose-one'
export type DeckStateSource = 'baseline' | 'tracked'

export interface ExplorationContext {
  factionId?: string
  trait: ExplorationTrait
  planetId?: string
  systemId?: string
  hasMech?: boolean
  hasSleeperToken?: boolean
  controlsPlanet?: boolean
  gainedPlanetControl?: boolean
  timing?: ExplorationTiming
  components?: string[]
  deckState?: ExplorationDeckState
}

export interface ExplorationGuidance {
  title: string
  message: string
  priority: 'info' | 'recommendation' | 'warning'
}

export interface ExplorationProbabilityEffect {
  mode: ProbabilityMode
  label: string
}

export interface ExplorationModifier {
  sourceComponentId: string
  label: string
  appliesTo: (context: ExplorationContext) => boolean
  modifyProbability?: ExplorationProbabilityEffect
  strategicGuidance?: ExplorationGuidance
}

export interface ExplorationTrigger {
  sourceComponentId: string
  label: string
  timing: ExplorationTiming
  appliesTo: (context: ExplorationContext) => boolean
  guidance: ExplorationGuidance
}

export interface ExplorationCardCount {
  card: ExplorationCard
  remainingCount: number
}

export interface ResolvedExplorationDeck {
  trait: ExplorationTrait
  cards: ExplorationCardCount[]
  totalRemaining: number
  source: DeckStateSource
  usedBaselineFallback: boolean
}

export interface OutcomeProbabilityRow {
  outcome: ExplorationOutcomeDefinition
  matchingCount: number
  totalRemaining: number
  probability: number
  normalProbability: number
  mode: ProbabilityMode
  source: DeckStateSource
  usedBaselineFallback: boolean
}

export interface DeckCompositionRow {
  id: string
  name: string
  quantity: number
  tags: ExplorationTag[]
}

export interface ExplorationDeckDescription {
  trait: ExplorationTrait
  title: string
  vibe: string
  recommendation: string
  summary: string
  probabilityMode: ProbabilityMode
  deck: ResolvedExplorationDeck
  outcomes: OutcomeProbabilityRow[]
  composition: DeckCompositionRow[]
  modifiers: ExplorationModifier[]
  triggers: ExplorationTrigger[]
  guidance: ExplorationGuidance[]
}

const TRAIT_TEXT: Record<ExplorationTrait, { title: string; vibe: string; recommendation: string; summaryOutcomes: string[] }> = {
  cultural: {
    title: 'Cultural',
    vibe: 'Relics + permanent planet upgrades',
    recommendation: 'Infantry is fine; NRA mechs are excellent when relic hunting.',
    summaryOutcomes: ['fragment', 'unit-generation'],
  },
  hazardous: {
    title: 'Hazardous',
    vibe: 'Mechs turn danger into immediate economy',
    recommendation:
      'Bring a mech whenever practical — a mech resolves the 9 payoff cards without sacrificing an infantry.',
    summaryOutcomes: ['fragment', 'mech-payoff'],
  },
  industrial: {
    title: 'Industrial',
    vibe: 'Flexible economy + mech generation + tech skips',
    recommendation: "Infantry is fine; Local Fabricators can create a mech for you.",
    summaryOutcomes: ['fragment', 'economy'],
  },
  frontier: {
    title: 'Frontier',
    vibe: 'Deep-space bonuses from frontier tokens',
    recommendation: 'Explore with Dark Energy Tap or other frontier-token effects.',
    summaryOutcomes: ['fragment', 'economy'],
  },
}

/**
 * Components a faction always has from setup: faction abilities, always-unlocked
 * agents, mechs, and starting technologies. Treating these as implied keeps
 * faction-aware guidance working when a session records only a faction, so no
 * faction is disadvantaged by how much detail the user happened to enter.
 *
 * Components that must be unlocked or acquired — commanders, heroes, relics, and
 * researched technologies — are deliberately absent and still require recording.
 */
export const INHERENT_FACTION_COMPONENTS: Record<string, readonly string[]> = {
  nra: ['ability:distant-suns', 'ability:fabrication', 'agent:dart-and-tai', 'technology:psychoarchaeology'],
  saar: ['ability:scavenge', 'ability:nomadic', 'mech:scavenger-zeta'],
  titans: ['ability:terragenesis', 'technology:scanlink-drone-network'],
  empyrean: ['technology:dark-energy-tap'],
}

function hasComponent(context: ExplorationContext, componentId: string): boolean {
  if (context.components?.includes(componentId)) return true
  if (!context.factionId) return false
  return (INHERENT_FACTION_COMPONENTS[context.factionId] ?? []).includes(componentId)
}

function isFaction(context: ExplorationContext, factionId: string): boolean {
  return context.factionId === factionId
}

function isPlanetTrait(context: ExplorationContext): boolean {
  return context.trait === 'cultural' || context.trait === 'hazardous' || context.trait === 'industrial'
}

export const EXPLORATION_MODIFIERS: ExplorationModifier[] = [
  {
    sourceComponentId: 'ability:distant-suns',
    label: 'Distant Suns',
    appliesTo: (context) => isFaction(context, 'nra') && isPlanetTrait(context) && context.hasMech === true && hasComponent(context, 'ability:distant-suns'),
    modifyProbability: { mode: 'draw-two-choose-one', label: 'Draw 2 → choose 1' },
    strategicGuidance: {
      title: 'Distant Suns',
      message: 'With an NRA mech on the planet, show the chance to see at least one matching card among two draws.',
      priority: 'recommendation',
    },
  },
  {
    sourceComponentId: 'technology:psychoarchaeology',
    label: 'Psychoarchaeology',
    appliesTo: (context) => context.trait === 'industrial' && hasComponent(context, 'technology:psychoarchaeology'),
    strategicGuidance: {
      title: 'Psychoarchaeology',
      message: 'Industrial tech-skip attachments are strategically stronger, but card odds are unchanged.',
      priority: 'info',
    },
  },
  {
    sourceComponentId: 'mech:scavenger-zeta',
    label: 'Scavenger Zeta',
    appliesTo: (context) => isFaction(context, 'saar') && context.hasMech === true && hasComponent(context, 'mech:scavenger-zeta'),
    strategicGuidance: {
      title: 'Scavenger Zeta',
      message: 'Saar mechs support mobile expansion; evaluate exploration without assuming structures are planet-bound.',
      priority: 'info',
    },
  },
]

export const EXPLORATION_TRIGGERS: ExplorationTrigger[] = [
  {
    sourceComponentId: 'ability:fabrication',
    label: 'Fabrication',
    timing: 'explore-planet',
    appliesTo: (context) => isFaction(context, 'nra') && isPlanetTrait(context) && hasComponent(context, 'ability:fabrication'),
    guidance: {
      title: 'Fabrication',
      message: 'NRA can convert relic fragments into additional material value as exploration progresses.',
      priority: 'info',
    },
  },
  {
    sourceComponentId: 'commander:garv-and-gunn',
    label: 'Garv & Gunn',
    timing: 'explore-planet',
    appliesTo: (context) => isFaction(context, 'nra') && isPlanetTrait(context) && hasComponent(context, 'commander:garv-and-gunn'),
    guidance: {
      title: 'Garv & Gunn',
      message: 'NRA commander value rises with relic-fragment access; prioritize high-fragment exploration when relevant.',
      priority: 'info',
    },
  },
  {
    sourceComponentId: 'agent:dart-and-tai',
    label: 'Dart & Tai',
    timing: 'explore-planet',
    appliesTo: (context) => isFaction(context, 'nra') && isPlanetTrait(context) && hasComponent(context, 'agent:dart-and-tai'),
    guidance: {
      title: 'Dart & Tai',
      message: 'Remember NRA agent timing around exploration and fragment conversion decisions.',
      priority: 'info',
    },
  },
  {
    sourceComponentId: 'technology:pre-fab-arcologies',
    label: 'Pre-Fab Arcologies',
    timing: 'explore-planet',
    appliesTo: (context) => isPlanetTrait(context) && hasComponent(context, 'technology:pre-fab-arcologies'),
    guidance: {
      title: 'Pre-Fab Arcologies',
      message: 'Planet attachments and exploration timing can improve the value of this explored planet.',
      priority: 'info',
    },
  },
  {
    sourceComponentId: 'ability:terragenesis',
    label: 'Terragenesis',
    timing: 'explore-planet',
    appliesTo: (context) =>
      isFaction(context, 'titans') &&
      isPlanetTrait(context) &&
      context.hasSleeperToken !== true &&
      hasComponent(context, 'ability:terragenesis'),
    guidance: {
      title: 'Terragenesis',
      message: 'After exploring, place or move a sleeper token here if the planet has none.',
      priority: 'recommendation',
    },
  },
  {
    sourceComponentId: 'technology:scanlink-drone-network',
    label: 'Scanlink Drone Network',
    timing: 'activate-system',
    appliesTo: (context) =>
      context.timing === 'activate-system' &&
      isPlanetTrait(context) &&
      context.controlsPlanet === true &&
      hasComponent(context, 'technology:scanlink-drone-network'),
    guidance: {
      title: 'Scanlink Drone Network',
      message: 'When activating this system, you may explore one controlled planet there.',
      priority: 'recommendation',
    },
  },
  {
    sourceComponentId: 'technology:dark-energy-tap',
    label: 'Dark Energy Tap',
    timing: 'tactical-action',
    appliesTo: (context) =>
      context.timing === 'tactical-action' &&
      context.trait === 'frontier' &&
      hasComponent(context, 'technology:dark-energy-tap'),
    guidance: {
      title: 'Dark Energy Tap',
      message: 'After moving into a system with a frontier token, explore the Frontier deck.',
      priority: 'recommendation',
    },
  },
  {
    sourceComponentId: 'hero:conservator-procyon',
    label: 'Conservator Procyon',
    timing: 'tactical-action',
    appliesTo: (context) => isFaction(context, 'empyrean') && context.trait === 'frontier' && hasComponent(context, 'hero:conservator-procyon'),
    guidance: {
      title: 'Conservator Procyon',
      message: 'Empyrean hero turns frontier tokens into a burst of exploration opportunities.',
      priority: 'info',
    },
  },
  {
    sourceComponentId: 'relic:the-crown-of-emphidia',
    label: 'Crown of Emphidia',
    timing: 'component-action',
    appliesTo: (context) => isPlanetTrait(context) && hasComponent(context, 'relic:the-crown-of-emphidia'),
    guidance: {
      title: 'Crown of Emphidia',
      message: 'After a tactical action, exhaust the Crown to explore one planet you control.',
      priority: 'recommendation',
    },
  },
  {
    sourceComponentId: 'ability:scavenge',
    label: 'Scavenge',
    timing: 'explore-planet',
    appliesTo: (context) =>
      isFaction(context, 'saar') &&
      isPlanetTrait(context) &&
      context.gainedPlanetControl === true &&
      hasComponent(context, 'ability:scavenge'),
    guidance: {
      title: 'Scavenge',
      message: 'Because Saar just gained control, resolve Scavenge for +1 trade good alongside the exploration result.',
      priority: 'recommendation',
    },
  },
]

function pairCombinations(count: number): number {
  return count < 2 ? 0 : (count * (count - 1)) / 2
}

function normalProbability(matchingCount: number, totalRemaining: number): number {
  return totalRemaining <= 0 ? 0 : matchingCount / totalRemaining
}

function drawTwoProbability(matchingCount: number, totalRemaining: number): number {
  if (totalRemaining <= 0 || matchingCount <= 0) return 0
  if (totalRemaining === 1) return 1
  return 1 - pairCombinations(totalRemaining - matchingCount) / pairCombinations(totalRemaining)
}

export function calculateExplorationProbability(
  matchingCount: number,
  totalRemaining: number,
  mode: ProbabilityMode = 'normal',
): number {
  return mode === 'draw-two-choose-one'
    ? drawTwoProbability(matchingCount, totalRemaining)
    : normalProbability(matchingCount, totalRemaining)
}

export function resolveExplorationDeck(trait: ExplorationTrait, deckState?: ExplorationDeckState): ResolvedExplorationDeck {
  const deck = EXPLORATION_DECKS[trait]
  const useTracked = deckState?.trait === trait && deckState.remaining
  const cards = deck.cards.map((card) => ({
    card,
    remainingCount: useTracked ? Math.max(0, deckState.remaining?.[card.name] ?? 0) : card.quantity,
  }))

  return {
    trait,
    cards,
    totalRemaining: cards.reduce((total, next) => total + next.remainingCount, 0),
    source: useTracked ? 'tracked' : 'baseline',
    usedBaselineFallback: deckState?.trait === trait && deckState.remaining === undefined,
  }
}

function cardMatches(card: ExplorationCard, outcome: ExplorationOutcomeDefinition): boolean {
  return outcome.tags.some((tag) => card.tags.includes(tag))
}

function matchingCount(deck: ResolvedExplorationDeck, outcome: ExplorationOutcomeDefinition): number {
  return deck.cards
    .filter(({ card }) => cardMatches(card, outcome))
    .reduce((total, next) => total + next.remainingCount, 0)
}

export function applicableExplorationModifiers(context: ExplorationContext): ExplorationModifier[] {
  return EXPLORATION_MODIFIERS.filter((modifier) => modifier.appliesTo(context))
}

export function applicableExplorationTriggers(context: ExplorationContext): ExplorationTrigger[] {
  return EXPLORATION_TRIGGERS.filter((trigger) => trigger.appliesTo(context))
}

export function calculateOutcomeProbabilities(
  trait: ExplorationTrait,
  context: ExplorationContext = { trait },
): OutcomeProbabilityRow[] {
  const deck = resolveExplorationDeck(trait, context.deckState)
  const modifier = applicableExplorationModifiers({ ...context, trait }).find((candidate) => candidate.modifyProbability)
  const mode = modifier?.modifyProbability?.mode ?? 'normal'

  return EXPLORATION_OUTCOMES[trait].map((outcome) => {
    const matches = matchingCount(deck, outcome)
    return {
      outcome,
      matchingCount: matches,
      totalRemaining: deck.totalRemaining,
      probability: calculateExplorationProbability(matches, deck.totalRemaining, mode),
      normalProbability: calculateExplorationProbability(matches, deck.totalRemaining, 'normal'),
      mode,
      source: deck.source,
      usedBaselineFallback: deck.usedBaselineFallback,
    }
  })
}

function percent(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)}%`
}

function summaryFor(trait: ExplorationTrait, rows: OutcomeProbabilityRow[]): string {
  const byId = new Map(rows.map((row) => [row.outcome.id, row]))
  return TRAIT_TEXT[trait].summaryOutcomes
    .map((id) => byId.get(id))
    .filter((row): row is OutcomeProbabilityRow => Boolean(row))
    .map((row) => `${percent(row.probability)} ${row.outcome.label.toLowerCase()}`)
    .join(' · ')
}

export function describeDeck(trait: ExplorationTrait, context: ExplorationContext = { trait }): ExplorationDeckDescription {
  const resolvedContext = { ...context, trait }
  const deck = resolveExplorationDeck(trait, resolvedContext.deckState)
  const modifiers = applicableExplorationModifiers(resolvedContext)
  const triggers = applicableExplorationTriggers(resolvedContext)
  const outcomes = calculateOutcomeProbabilities(trait, resolvedContext)
  const text = TRAIT_TEXT[trait]
  const probabilityMode = outcomes[0]?.mode ?? 'normal'

  return {
    trait,
    title: probabilityMode === 'draw-two-choose-one' ? `${text.title} — Distant Suns` : text.title,
    vibe: text.vibe,
    recommendation: text.recommendation,
    summary: summaryFor(trait, outcomes),
    probabilityMode,
    deck,
    outcomes,
    composition: deck.cards.map(({ card, remainingCount }) => ({
      id: card.id,
      name: card.name,
      quantity: remainingCount,
      tags: card.tags,
    })),
    modifiers,
    triggers,
    guidance: [
      ...modifiers.map((modifier) => modifier.strategicGuidance).filter((guidance): guidance is ExplorationGuidance => Boolean(guidance)),
      ...triggers.map((trigger) => trigger.guidance),
    ],
  }
}
