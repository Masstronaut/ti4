import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  calculateOutcomeProbabilities,
  describeDeck,
  resolveExplorationDeck,
  type ExplorationContext,
} from './exploration'
import {
  EXPLORATION_DECKS,
  explorationDeckTotal,
  type ExplorationTag,
} from './explorationData'
import type { ExplorationTrait } from '../session/types'

function closeTo(actual: number, expected: number, tolerance = 0.001): void {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should be within ${tolerance} of ${expected}`)
}

function countTagged(trait: ExplorationTrait, tag: ExplorationTag): number {
  return EXPLORATION_DECKS[trait].cards
    .filter((card) => card.tags.includes(tag))
    .reduce((total, card) => total + card.quantity, 0)
}

function rowProbability(trait: ExplorationTrait, outcomeId: string, context: Partial<ExplorationContext> = {}): number {
  const row = calculateOutcomeProbabilities(trait, { trait, ...context }).find((candidate) => candidate.outcome.id === outcomeId)
  assert.ok(row, `missing ${outcomeId}`)
  return row.probability
}

describe('exploration deck data', () => {
  it('has 20-card planet decks and a first-class frontier deck', () => {
    assert.equal(explorationDeckTotal('cultural'), 20)
    assert.equal(explorationDeckTotal('hazardous'), 20)
    assert.equal(explorationDeckTotal('industrial'), 20)
    assert.equal(explorationDeckTotal('frontier'), 20)
    assert.equal(EXPLORATION_DECKS.frontier.trait, 'frontier')
  })

  it('matches the published duplicated-card counts', () => {
    assert.equal(countTagged('cultural', 'fragment'), 9)
    assert.equal(EXPLORATION_DECKS.cultural.cards.find((card) => card.name === 'Freelancers')?.quantity, 3)
    assert.equal(EXPLORATION_DECKS.cultural.cards.find((card) => card.name === 'Mercenary Outfit')?.quantity, 3)
    for (const name of ['Dyson Sphere', 'Paradise World', 'Tomb of Emphidia', 'Demilitarized Zone', 'Gamma Wormhole']) {
      assert.equal(EXPLORATION_DECKS.cultural.cards.find((card) => card.name === name)?.quantity, 1)
    }

    assert.equal(countTagged('hazardous', 'fragment'), 7)
    for (const name of ['Core Mine', 'Expedition', 'Volatile Fuel Source']) {
      assert.equal(EXPLORATION_DECKS.hazardous.cards.find((card) => card.name === name)?.quantity, 3)
    }
    for (const name of ['Lazax Survivors', 'Mining World', 'Rich World', 'Warfare Research Facility']) {
      assert.equal(EXPLORATION_DECKS.hazardous.cards.find((card) => card.name === name)?.quantity, 1)
    }

    assert.equal(countTagged('industrial', 'fragment'), 5)
    for (const name of ['Abandoned Warehouses', 'Functioning Base', 'Local Fabricators']) {
      assert.equal(EXPLORATION_DECKS.industrial.cards.find((card) => card.name === name)?.quantity, 4)
    }
    assert.equal(countTagged('industrial', 'tech-skip'), 3)
  })
})

describe('exploration probability engine', () => {
  it('matches baseline and Distant Suns published fragment probabilities', () => {
    closeTo(rowProbability('cultural', 'fragment'), 0.45)
    closeTo(rowProbability('hazardous', 'fragment'), 0.35)
    closeTo(rowProbability('industrial', 'fragment'), 0.25)

    const nraMech = { factionId: 'nra', hasMech: true, components: ['ability:distant-suns'] }
    closeTo(rowProbability('cultural', 'fragment', nraMech), 0.7105, 0.001)
    closeTo(rowProbability('hazardous', 'fragment', nraMech), 0.5895, 0.001)
    closeTo(rowProbability('industrial', 'fragment', nraMech), 0.4474, 0.001)
  })

  it('uses hypergeometric math for tracked partial decks', () => {
    const rows = calculateOutcomeProbabilities('cultural', {
      trait: 'cultural',
      factionId: 'nra',
      hasMech: true,
      components: ['ability:distant-suns'],
      deckState: {
        trait: 'cultural',
        remaining: {
          'Cultural Relic Fragment': 2,
          Freelancers: 1,
          'Gamma Wormhole': 1,
        },
      },
    })
    const fragment = rows.find((row) => row.outcome.id === 'fragment')
    assert.ok(fragment)
    assert.equal(fragment.totalRemaining, 4)
    assert.equal(fragment.matchingCount, 2)
    closeTo(fragment.normalProbability, 0.5)
    closeTo(fragment.probability, 5 / 6)
    assert.equal(fragment.source, 'tracked')
  })

  it('falls back to baseline when remaining state is unknown and reports it', () => {
    const deck = resolveExplorationDeck('hazardous', { trait: 'hazardous' })
    assert.equal(deck.source, 'baseline')
    assert.equal(deck.usedBaselineFallback, true)

    const row = calculateOutcomeProbabilities('hazardous', { trait: 'hazardous', deckState: { trait: 'hazardous' } })[0]
    assert.equal(row.usedBaselineFallback, true)
  })
})

describe('component-driven modifiers and triggers', () => {
  it('applies Distant Suns only for NRA with a mech and the component', () => {
    const base = describeDeck('cultural', { trait: 'cultural', factionId: 'nra', components: ['ability:distant-suns'] })
    assert.equal(base.probabilityMode, 'normal')

    const wrongFaction = describeDeck('cultural', {
      trait: 'cultural',
      factionId: 'saar',
      hasMech: true,
      components: ['ability:distant-suns'],
    })
    assert.equal(wrongFaction.probabilityMode, 'normal')

    const active = describeDeck('cultural', {
      trait: 'cultural',
      factionId: 'nra',
      hasMech: true,
      components: ['ability:distant-suns'],
    })
    assert.equal(active.probabilityMode, 'draw-two-choose-one')
    assert.ok(active.modifiers.some((modifier) => modifier.sourceComponentId === 'ability:distant-suns'))
  })

  it('lets Psychoarchaeology change guidance without changing probabilities', () => {
    const base = describeDeck('industrial', { trait: 'industrial' })
    const psycho = describeDeck('industrial', {
      trait: 'industrial',
      components: ['technology:psychoarchaeology'],
    })
    assert.deepEqual(
      psycho.outcomes.map((row) => row.probability),
      base.outcomes.map((row) => row.probability),
    )
    assert.ok(psycho.guidance.some((guidance) => guidance.title === 'Psychoarchaeology'))
  })

  it('surfaces Titans, Empyrean, Scanlink, and Crown exploration triggers', () => {
    const titans = describeDeck('hazardous', {
      trait: 'hazardous',
      factionId: 'titans',
      hasSleeperToken: false,
      components: ['ability:terragenesis'],
    })
    assert.ok(titans.triggers.some((trigger) => trigger.sourceComponentId === 'ability:terragenesis'))

    const empyrean = describeDeck('frontier', {
      trait: 'frontier',
      factionId: 'empyrean',
      timing: 'tactical-action',
      components: ['technology:dark-energy-tap', 'hero:conservator-procyon'],
    })
    assert.ok(empyrean.triggers.some((trigger) => trigger.sourceComponentId === 'technology:dark-energy-tap'))
    assert.ok(empyrean.triggers.some((trigger) => trigger.sourceComponentId === 'hero:conservator-procyon'))

    const scanlink = describeDeck('industrial', {
      trait: 'industrial',
      timing: 'activate-system',
      controlsPlanet: true,
      components: ['technology:scanlink-drone-network'],
    })
    assert.ok(scanlink.triggers.some((trigger) => trigger.sourceComponentId === 'technology:scanlink-drone-network'))

    const crown = describeDeck('cultural', {
      trait: 'cultural',
      components: ['relic:the-crown-of-emphidia'],
    })
    assert.ok(crown.triggers.some((trigger) => trigger.sourceComponentId === 'relic:the-crown-of-emphidia'))
  })

  it('gives Clan of Saar Scavenge guidance through the generic pipeline', () => {
    const saar = describeDeck('industrial', {
      trait: 'industrial',
      factionId: 'saar',
      gainedPlanetControl: true,
      components: ['ability:scavenge'],
    })
    assert.equal(saar.probabilityMode, 'normal')
    assert.ok(saar.triggers.some((trigger) => trigger.sourceComponentId === 'ability:scavenge'))
    assert.ok(saar.guidance.some((guidance) => guidance.message.includes('+1 trade good')))
  })
})
