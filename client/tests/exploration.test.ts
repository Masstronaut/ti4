import { flushSync, mount, unmount } from 'svelte'
import { beforeEach, describe, expect, test } from 'vitest'
import explorationCsv from '../public/exploration.csv?raw'
import ExplorePage from '../src/routes/explore/+page.svelte'
import {
  applicableExplorationModifiers,
  applicableExplorationTriggers,
  calculateExplorationProbability,
  calculateOutcomeProbabilities,
  describeDeck,
  EXPLORATION_MODIFIERS,
  EXPLORATION_TRIGGERS,
  INHERENT_FACTION_COMPONENTS,
  resolveExplorationDeck,
  type ExplorationContext,
} from '../src/lib/game/exploration'
import {
  EXPLORATION_DECKS,
  EXPLORATION_OUTCOMES,
  EXPLORATION_TRAITS,
  explorationDeckTotal,
} from '../src/lib/game/explorationData'
import type { ExplorationDeckState, ExplorationTrait } from '../src/lib/session/types'

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += char
      }
    } else if (char === '"') {
      inQuotes = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (char !== '\r') {
      field += char
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

const DECK_TRAITS: ExplorationTrait[] = ['cultural', 'hazardous', 'industrial', 'frontier']

function csvEntriesFor(trait: ExplorationTrait): Array<[string, number]> {
  return parseCsv(explorationCsv)
    .slice(1)
    .filter((columns) => columns[0] && columns[1] === trait)
    .map((columns) => [columns[0], Number(columns[2])] as [string, number])
    .sort((left, right) => left[0].localeCompare(right[0]))
}

function dataEntriesFor(trait: ExplorationTrait): Array<[string, number]> {
  return EXPLORATION_DECKS[trait].cards
    .map((card) => [card.name, card.quantity] as [string, number])
    .sort((left, right) => left[0].localeCompare(right[0]))
}

function quantityFor(trait: ExplorationTrait, name: string): number {
  const card = EXPLORATION_DECKS[trait].cards.find((candidate) => candidate.name === name)
  expect(card, `${trait} deck should contain ${name}`).toBeDefined()
  return card!.quantity
}

function outcomeRows(trait: ExplorationTrait, context: Partial<ExplorationContext> = {}) {
  return calculateOutcomeProbabilities(trait, { trait, ...context })
}

function outcomeRow(trait: ExplorationTrait, outcomeId: string, context: Partial<ExplorationContext> = {}) {
  const row = outcomeRows(trait, context).find((candidate) => candidate.outcome.id === outcomeId)
  expect(row, `${trait} deck should expose a ${outcomeId} outcome`).toBeDefined()
  return row!
}

function percent1(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

let instance: ReturnType<typeof mount> | null = null

function renderPage(): void {
  const target = document.createElement('div')
  document.body.appendChild(target)
  instance = mount(ExplorePage as never, { target }) as never
}

beforeEach(() => {
  if (instance) unmount(instance as never)
  instance = null
  document.body.innerHTML = ''
})

describe('deck composition sourced from exploration.csv', () => {
  test('planet decks total exactly 20 cards and frontier is a first-class fourth deck', () => {
    expect(explorationDeckTotal('cultural')).toBe(20)
    expect(explorationDeckTotal('hazardous')).toBe(20)
    expect(explorationDeckTotal('industrial')).toBe(20)
    expect(EXPLORATION_TRAITS).toEqual(['cultural', 'hazardous', 'industrial', 'frontier'])
    expect(EXPLORATION_DECKS.frontier.trait).toBe('frontier')
    expect(explorationDeckTotal('frontier')).toBe(20)

    const frontier = describeDeck('frontier')
    expect(frontier.title).toBe('Frontier')
    expect(frontier.outcomes.length).toBeGreaterThan(0)
    expect(frontier.outcomes.every((row) => row.totalRemaining === 20)).toBe(true)
  })

  test('every card name and quantity in each deck matches the csv source', () => {
    for (const trait of DECK_TRAITS) {
      expect(dataEntriesFor(trait), `${trait} deck should mirror exploration.csv`).toEqual(csvEntriesFor(trait))
    }
  })

  test('duplicated cards are grouped with the published counts', () => {
    expect(quantityFor('cultural', 'Cultural Relic Fragment')).toBe(9)
    expect(quantityFor('cultural', 'Freelancers')).toBe(3)
    expect(quantityFor('cultural', 'Mercenary Outfit')).toBe(3)
    for (const single of ['Demilitarized Zone', 'Dyson Sphere', 'Paradise World', 'Tomb of Emphidia', 'Gamma Wormhole']) {
      expect(quantityFor('cultural', single)).toBe(1)
    }
    expect(EXPLORATION_DECKS.cultural.cards).toHaveLength(8)

    expect(quantityFor('hazardous', 'Hazardous Relic Fragment')).toBe(7)
    for (const triplicate of ['Core Mine', 'Expedition', 'Volatile Fuel Source']) {
      expect(quantityFor('hazardous', triplicate)).toBe(3)
    }
    for (const single of ['Lazax Survivors', 'Mining World', 'Rich World', 'Warfare Research Facility']) {
      expect(quantityFor('hazardous', single)).toBe(1)
    }
    expect(EXPLORATION_DECKS.hazardous.cards).toHaveLength(8)

    expect(quantityFor('industrial', 'Industrial Relic Fragment')).toBe(5)
    for (const quadruplicate of ['Abandoned Warehouses', 'Functioning Base', 'Local Fabricators']) {
      expect(quantityFor('industrial', quadruplicate)).toBe(4)
    }
    const techSkipSingles = EXPLORATION_DECKS.industrial.cards.filter((card) => card.tags.includes('tech-skip'))
    expect(techSkipSingles.map((card) => card.name).sort()).toEqual([
      'Biotic Research Facility',
      'Cybernetic Research Facility',
      'Propulsion Research Facility',
    ])
    expect(techSkipSingles.every((card) => card.quantity === 1)).toBe(true)
    expect(EXPLORATION_DECKS.industrial.cards).toHaveLength(7)
  })
})

describe('fresh-deck normal probabilities', () => {
  test('cultural: 45% fragments, 30% unit generation, 20% attachments, 5% wormhole', () => {
    const rows = outcomeRows('cultural')
    expect(rows.every((row) => row.mode === 'normal')).toBe(true)
    expect(rows.every((row) => row.source === 'baseline')).toBe(true)

    const byId = new Map(rows.map((row) => [row.outcome.id, row]))
    expect(byId.get('fragment')?.matchingCount).toBe(9)
    expect(byId.get('fragment')?.probability).toBe(0.45)
    expect(byId.get('unit-generation')?.matchingCount).toBe(6)
    expect(byId.get('unit-generation')?.probability).toBe(0.3)
    expect(byId.get('attachment')?.matchingCount).toBe(4)
    expect(byId.get('attachment')?.probability).toBe(0.2)
    expect(byId.get('wormhole')?.matchingCount).toBe(1)
    expect(byId.get('wormhole')?.probability).toBe(0.05)
  })

  test('hazardous: 35% fragments and 45% mech-payoff across its 9 payoff cards', () => {
    expect(outcomeRow('hazardous', 'fragment').probability).toBe(0.35)
    const mechPayoff = outcomeRow('hazardous', 'mech-payoff')
    expect(mechPayoff.matchingCount).toBe(9)
    expect(mechPayoff.probability).toBe(0.45)
    expect(outcomeRow('hazardous', 'attachment').probability).toBe(0.2)
  })

  test('industrial: 25% fragments, 60% economy, 15% tech-skip, 20% Local Fabricators', () => {
    expect(outcomeRow('industrial', 'fragment').probability).toBe(0.25)
    const economy = outcomeRow('industrial', 'economy')
    expect(economy.matchingCount).toBe(12)
    expect(economy.probability).toBe(0.6)
    const techSkip = outcomeRow('industrial', 'tech-skip')
    expect(techSkip.matchingCount).toBe(3)
    expect(techSkip.probability).toBe(0.15)
    const fabricators = outcomeRow('industrial', 'local-fabricators')
    expect(fabricators.matchingCount).toBe(4)
    expect(fabricators.probability).toBe(0.2)
  })

  test('probability primitive is matching cards over remaining cards', () => {
    expect(calculateExplorationProbability(9, 20)).toBe(0.45)
    expect(calculateExplorationProbability(0, 20)).toBe(0)
    expect(calculateExplorationProbability(5, 0)).toBe(0)
  })
})

describe('NRA Distant Suns draw-two-choose-one probabilities', () => {
  const nraMech: Partial<ExplorationContext> = { factionId: 'nra', hasMech: true }

  test('fragment odds jump to the published 71.1% / 58.9% / 44.7%', () => {
    const cultural = outcomeRow('cultural', 'fragment', nraMech)
    expect(cultural.probability).toBeCloseTo(1 - 55 / 190, 12)
    expect(percent1(cultural.probability)).toBe('71.1%')
    expect(cultural.normalProbability).toBe(0.45)
    expect(cultural.mode).toBe('draw-two-choose-one')

    expect(outcomeRow('hazardous', 'fragment', nraMech).probability).toBeCloseTo(1 - 78 / 190, 12)
    expect(percent1(outcomeRow('hazardous', 'fragment', nraMech).probability)).toBe('58.9%')
    expect(outcomeRow('industrial', 'fragment', nraMech).probability).toBeCloseTo(1 - 105 / 190, 12)
    expect(percent1(outcomeRow('industrial', 'fragment', nraMech).probability)).toBe('44.7%')
  })

  test('hazardous mech-payoff reaches 71.1% via 1 - C(11,2)/C(20,2)', () => {
    const row = outcomeRow('hazardous', 'mech-payoff', nraMech)
    expect(row.probability).toBeCloseTo(1 - 55 / 190, 12)
    expect(percent1(row.probability)).toBe('71.1%')
  })

  test('industrial economy follows the same formula: 1 - C(20-12,2)/C(20,2) = 162/190', () => {
    const row = outcomeRow('industrial', 'economy', nraMech)
    expect(row.probability).toBeCloseTo(1 - 28 / 190, 12)
    expect(row.probability).toBeCloseTo(162 / 190, 12)
    expect(percent1(row.probability)).toBe('85.3%')
  })

  test('tech-skip and Local Fabricators draw-two odds stay exact', () => {
    const techSkip = outcomeRow('industrial', 'tech-skip', nraMech)
    expect(techSkip.probability).toBeCloseTo(1 - 136 / 190, 12)
    expect(percent1(techSkip.probability)).toBe('28.4%')

    const fabricators = outcomeRow('industrial', 'local-fabricators', nraMech)
    expect(fabricators.probability).toBeCloseTo(1 - 120 / 190, 12)
    expect(percent1(fabricators.probability)).toBe('36.8%')
  })

  test('draw-two primitive never reports impossible odds', () => {
    expect(calculateExplorationProbability(9, 20, 'draw-two-choose-one')).toBeCloseTo(135 / 190, 12)
    expect(calculateExplorationProbability(0, 20, 'draw-two-choose-one')).toBe(0)
    expect(calculateExplorationProbability(1, 1, 'draw-two-choose-one')).toBe(1)
  })
})

describe('Distant Suns applies only when its conditions hold', () => {
  test('NRA faction with a mech on a planet deck switches the mode', () => {
    const description = describeDeck('hazardous', { trait: 'hazardous', factionId: 'nra', hasMech: true })
    expect(description.probabilityMode).toBe('draw-two-choose-one')
    expect(description.title).toBe('Hazardous — Distant Suns')
    expect(description.modifiers.some((modifier) => modifier.sourceComponentId === 'ability:distant-suns')).toBe(true)
  })

  test('a missing mech keeps normal odds even for NRA', () => {
    expect(describeDeck('cultural', { trait: 'cultural', factionId: 'nra' }).probabilityMode).toBe('normal')
    expect(describeDeck('cultural', { trait: 'cultural', factionId: 'nra', hasMech: false }).probabilityMode).toBe('normal')
    expect(outcomeRow('cultural', 'fragment', { factionId: 'nra' }).probability).toBe(0.45)
  })

  test('other factions never receive Distant Suns odds', () => {
    expect(describeDeck('cultural', { trait: 'cultural', factionId: 'saar', hasMech: true }).probabilityMode).toBe('normal')
    expect(outcomeRow('cultural', 'fragment', { factionId: 'saar', hasMech: true }).probability).toBe(0.45)
  })

  test('frontier exploration is not a planet exploration, so no Distant Suns', () => {
    expect(describeDeck('frontier', { trait: 'frontier', factionId: 'nra', hasMech: true }).probabilityMode).toBe('normal')
  })
})

describe('component-driven modifier architecture', () => {
  test('modifiers and triggers are declarative data attached to component ids with predicates', () => {
    for (const modifier of EXPLORATION_MODIFIERS) {
      expect(typeof modifier.sourceComponentId).toBe('string')
      expect(typeof modifier.appliesTo).toBe('function')
      expect(modifier.label.length).toBeGreaterThan(0)
    }
    for (const trigger of EXPLORATION_TRIGGERS) {
      expect(typeof trigger.sourceComponentId).toBe('string')
      expect(typeof trigger.appliesTo).toBe('function')
      expect(['activate-system', 'explore-planet', 'tactical-action', 'component-action']).toContain(trigger.timing)
    }
    expect(EXPLORATION_MODIFIERS.filter((modifier) => modifier.modifyProbability).map((modifier) => modifier.sourceComponentId)).toEqual([
      'ability:distant-suns',
    ])
  })

  test('Psychoarchaeology adds guidance but never changes odds', () => {
    const psycho = EXPLORATION_MODIFIERS.find((modifier) => modifier.sourceComponentId === 'technology:psychoarchaeology')
    expect(psycho).toBeDefined()
    expect(psycho?.modifyProbability).toBeUndefined()
    expect(psycho?.strategicGuidance).toBeDefined()

    const baseline = outcomeRows('industrial')
    const guided = outcomeRows('industrial', { components: ['technology:psychoarchaeology'] })
    expect(guided.map((row) => row.probability)).toEqual(baseline.map((row) => row.probability))
    expect(applicableExplorationModifiers({ trait: 'industrial', components: ['technology:psychoarchaeology'] })).toHaveLength(1)

    const description = describeDeck('industrial', { trait: 'industrial', components: ['technology:psychoarchaeology'] })
    expect(description.guidance.some((note) => note.title === 'Psychoarchaeology' && /tech-skip/i.test(note.message))).toBe(true)
  })

  test('components alone can contribute triggers without any faction recorded', () => {
    const scanlink = applicableExplorationTriggers({
      trait: 'cultural',
      timing: 'activate-system',
      controlsPlanet: true,
      components: ['technology:scanlink-drone-network'],
    })
    expect(scanlink.some((trigger) => trigger.sourceComponentId === 'technology:scanlink-drone-network')).toBe(true)
  })
})

describe('inherent faction components keep faction-only sessions useful', () => {
  test('setup-implied components are declared per faction', () => {
    expect(INHERENT_FACTION_COMPONENTS.nra).toContain('ability:distant-suns')
    expect(INHERENT_FACTION_COMPONENTS.nra).toContain('technology:psychoarchaeology')
    expect(INHERENT_FACTION_COMPONENTS.saar).toContain('ability:scavenge')
    expect(INHERENT_FACTION_COMPONENTS.titans).toContain('ability:terragenesis')
    expect(INHERENT_FACTION_COMPONENTS.titans).toContain('technology:scanlink-drone-network')
    expect(INHERENT_FACTION_COMPONENTS.empyrean).toContain('technology:dark-energy-tap')
  })

  test('a session recording only the faction still yields NRA Distant Suns', () => {
    const description = describeDeck('cultural', { trait: 'cultural', factionId: 'nra', hasMech: true })
    expect(description.probabilityMode).toBe('draw-two-choose-one')
    expect(percent1(outcomeRow('cultural', 'fragment', { factionId: 'nra', hasMech: true }).probability)).toBe('71.1%')
    expect(description.guidance.some((note) => note.title === 'Distant Suns')).toBe(true)
  })

  test('a session recording only the faction still yields Saar Scavenge', () => {
    const description = describeDeck('industrial', {
      trait: 'industrial',
      factionId: 'saar',
      timing: 'explore-planet',
      gainedPlanetControl: true,
    })
    expect(description.probabilityMode).toBe('normal')
    const scavenge = description.triggers.find((trigger) => trigger.sourceComponentId === 'ability:scavenge')
    expect(scavenge).toBeDefined()
    expect(scavenge?.guidance.message).toMatch(/trade good/i)
  })
})

describe('faction and component exploration triggers', () => {
  test('Titans receive Terragenesis sleeper guidance on eligible planets without a sleeper', () => {
    const eligible = describeDeck('hazardous', { trait: 'hazardous', factionId: 'titans', timing: 'explore-planet' })
    const terragenesis = eligible.triggers.find((trigger) => trigger.sourceComponentId === 'ability:terragenesis')
    expect(terragenesis).toBeDefined()
    expect(terragenesis?.guidance.message).toMatch(/sleeper/i)

    const withSleeper = describeDeck('hazardous', {
      trait: 'hazardous',
      factionId: 'titans',
      timing: 'explore-planet',
      hasSleeperToken: true,
    })
    expect(withSleeper.triggers.some((trigger) => trigger.sourceComponentId === 'ability:terragenesis')).toBe(false)
  })

  test('Scanlink re-exploration surfaces when a controlled planet system is activated', () => {
    const activated = describeDeck('cultural', {
      trait: 'cultural',
      factionId: 'titans',
      timing: 'activate-system',
      controlsPlanet: true,
    })
    const scanlink = activated.triggers.find((trigger) => trigger.sourceComponentId === 'technology:scanlink-drone-network')
    expect(scanlink?.timing).toBe('activate-system')
    expect(scanlink?.guidance.message).toMatch(/activating this system/i)

    const withoutControl = describeDeck('cultural', {
      trait: 'cultural',
      factionId: 'titans',
      timing: 'activate-system',
      controlsPlanet: false,
    })
    expect(withoutControl.triggers.some((trigger) => trigger.sourceComponentId === 'technology:scanlink-drone-network')).toBe(false)
  })

  test('Empyrean gets Dark Energy Tap frontier triggers plus hero burst guidance', () => {
    const tactical = describeDeck('frontier', { trait: 'frontier', factionId: 'empyrean', timing: 'tactical-action' })
    const darkEnergyTap = tactical.triggers.find((trigger) => trigger.sourceComponentId === 'technology:dark-energy-tap')
    expect(darkEnergyTap?.timing).toBe('tactical-action')
    expect(darkEnergyTap?.guidance.message).toMatch(/frontier/i)

    const hero = describeDeck('frontier', {
      trait: 'frontier',
      factionId: 'empyrean',
      timing: 'tactical-action',
      components: ['hero:conservator-procyon'],
    })
    expect(hero.triggers.some((trigger) => trigger.sourceComponentId === 'hero:conservator-procyon')).toBe(true)
  })

  test('Crown of Emphidia repeat exploration is representable from its relic component', () => {
    const crown = describeDeck('industrial', {
      trait: 'industrial',
      timing: 'component-action',
      components: ['relic:the-crown-of-emphidia'],
    })
    const trigger = crown.triggers.find((candidate) => candidate.sourceComponentId === 'relic:the-crown-of-emphidia')
    expect(trigger?.timing).toBe('component-action')
    expect(trigger?.guidance.message).toMatch(/explore/i)
  })
})

describe('deck-state tracking', () => {
  test('the engine operates from tracked remaining counts and reports the basis', () => {
    const deckState: ExplorationDeckState = {
      trait: 'hazardous',
      remaining: {
        'Hazardous Relic Fragment': 4,
        'Core Mine': 3,
        Expedition: 3,
        'Volatile Fuel Source': 3,
        'Lazax Survivors': 1,
        'Mining World': 1,
        'Rich World': 1,
        'Warfare Research Facility': 1,
      },
    }
    const deck = resolveExplorationDeck('hazardous', deckState)
    expect(deck.source).toBe('tracked')
    expect(deck.usedBaselineFallback).toBe(false)
    expect(deck.totalRemaining).toBe(17)

    const fragment = outcomeRow('hazardous', 'fragment', { deckState })
    expect(fragment.matchingCount).toBe(4)
    expect(fragment.totalRemaining).toBe(17)
    expect(fragment.probability).toBeCloseTo(4 / 17, 12)
    expect(fragment.source).toBe('tracked')

    const description = describeDeck('hazardous', { trait: 'hazardous', deckState })
    expect(description.deck.source).toBe('tracked')
    expect(description.composition.find((card) => card.name === 'Hazardous Relic Fragment')?.quantity).toBe(4)
  })

  test('a nearly depleted deck collapses odds toward certainty without breaking', () => {
    const deckState: ExplorationDeckState = { trait: 'cultural', remaining: { 'Cultural Relic Fragment': 3 } }
    const rows = outcomeRows('cultural', { deckState })
    expect(rows.every((row) => row.totalRemaining === 3)).toBe(true)
    expect(outcomeRow('cultural', 'fragment', { deckState }).probability).toBe(1)
    expect(outcomeRow('cultural', 'unit-generation', { deckState }).probability).toBe(0)

    const empty = outcomeRows('cultural', { deckState: { trait: 'cultural', remaining: {} } })
    expect(empty.every((row) => Number.isFinite(row.probability) && row.probability === 0)).toBe(true)
  })

  test('unknown remaining counts fall back to fresh-deck baselines and say so', () => {
    const deck = resolveExplorationDeck('hazardous', { trait: 'hazardous' })
    expect(deck.source).toBe('baseline')
    expect(deck.usedBaselineFallback).toBe(true)

    const row = outcomeRow('hazardous', 'fragment', { deckState: { trait: 'hazardous' } })
    expect(row.probability).toBe(0.35)
    expect(row.usedBaselineFallback).toBe(true)
  })

  test('a tracked state for another deck is ignored rather than misapplied', () => {
    const deck = resolveExplorationDeck('industrial', { trait: 'cultural', remaining: { 'Cultural Relic Fragment': 1 } })
    expect(deck.source).toBe('baseline')
    expect(deck.totalRemaining).toBe(20)
  })
})

describe('guidance content', () => {
  test('hazardous warns that a mech avoids sacrificing infantry on its payoff cards', () => {
    const description = describeDeck('hazardous')
    expect(description.recommendation).toMatch(/mech/i)
    expect(description.recommendation).toMatch(/infantry/i)
    expect(description.recommendation).toMatch(/sacrific/i)
    expect(description.summary).toContain('35% relic fragment')
    expect(description.summary).toContain('45% mech/infantry payoff')
  })

  test('cultural identifies itself as the NRA relic-fragment deck', () => {
    const description = describeDeck('cultural')
    expect(description.recommendation).toMatch(/NRA/i)
    expect(description.recommendation).toMatch(/relic/i)
    expect(description.summary).toContain('45% relic fragment')
  })

  test('industrial says a mech is unnecessary and Local Fabricators can generate one', () => {
    const description = describeDeck('industrial')
    expect(description.recommendation).toMatch(/Local Fabricators/i)
    expect(description.recommendation).toMatch(/mech/i)
    expect(description.summary).toContain('25% relic fragment')
    expect(description.summary).toContain('60% economy/flexible cards')
  })
})

describe('/explore page', () => {
  test('mounts without crashing and leads with the recommendation and headline odds', () => {
    renderPage()

    expect(document.querySelector('h1')?.textContent).toBe('Exploration')
    const chips = Array.from(document.querySelectorAll('.traits button')).map((button) => button.textContent?.trim() ?? '')
    expect(chips).toEqual(['🔵 Cultural', '🔴 Hazardous', '🟢 Industrial', '⬦ Frontier'])

    const answer = document.querySelector('.answer')
    expect(answer?.textContent).toContain('Hazardous')
    expect(answer?.textContent).toContain('Bring a mech')
    expect(answer?.textContent).toMatch(/35% relic fragment/)

    const oddsRows = Array.from(document.querySelectorAll('.odds tbody tr')).map((row) => row.textContent ?? '')
    expect(oddsRows.length).toBeGreaterThanOrEqual(3)
    expect(oddsRows).toEqual(
      expect.arrayContaining([expect.stringContaining('Relic Fragment'), expect.stringContaining('Mech/infantry payoff')]),
    )
    expect(document.querySelector('details summary')?.textContent).toContain('Deck details')
  })

  test('switching to the frontier tab renders frontier odds without crashing', () => {
    renderPage()

    const frontierChip = Array.from(document.querySelectorAll('.traits button')).find((button) =>
      button.textContent?.includes('Frontier'),
    )
    frontierChip?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    flushSync()

    expect(document.querySelector('.answer .eyebrow')?.textContent).toBe('Frontier')
    const oddsRows = Array.from(document.querySelectorAll('.odds tbody tr')).map((row) => row.textContent ?? '')
    expect(oddsRows.some((row) => row.includes('Unknown Relic Fragment'))).toBe(true)
  })
})
