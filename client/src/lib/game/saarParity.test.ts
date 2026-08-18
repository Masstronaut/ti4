import assert from 'node:assert/strict'
import test from 'node:test'
import { loadCatalog } from '../../server/catalog'
import { simulateCombat } from './combat'
import { describeDeck } from './exploration'
import { buildFactionReference } from './factionSetup'
import { evaluatePublicObjective } from './objectives'
import { getReminders } from './reminders'
import { spaceDockCountForPlayer, structuresForPlayer, structuresOnPlanetsForPlayer } from './tiles'
import { applyMutations } from '../session/mutations'
import { createSession } from '../session/schema'
import type { GameSession } from '../session/types'

/**
 * Cross-cutting parity guarantee: the Clan of Saar must have equal capability
 * to every other faction in every feature.
 *
 * Saar break the assumptions that a naive implementation makes — their space
 * dock is a mobile unit in the space area, and Nomadic decouples scoring from
 * home-planet control. Each engine is exercised here so a regression in any one
 * of them fails loudly rather than quietly disadvantaging the faction.
 */

const catalog = await loadCatalog()

function saarGame(): GameSession {
  return createSession({
    name: 'Saar parity',
    players: [
      { id: 'saar', name: 'Saar', factionId: 'saar', isLocal: true },
      { id: 'rival', name: 'Rival', factionId: 'jolnar' },
    ],
  })
}

test('faction reference: the Floating Factory is a mobile space-area structure', () => {
  const faction = catalog.factions.find((entry) => entry.id === 'saar')
  assert.ok(faction)
  const reference = buildFactionReference(faction, catalog.cards)
  const dock = reference.units.find((profile) => profile.unit === 'space dock')

  assert.equal(dock?.placement, 'space')
  assert.equal(dock?.mobileStructure, true)
  assert.equal(dock?.base.name, 'Floating Factory I')
  assert.equal(dock?.upgrade?.name, 'Floating Factory II')
})

test('map: space-area docks count as structures and toward Rowl Sarrig', () => {
  const session = applyMutations(saarGame(), [
    { kind: 'SET_TILE', position: { q: 0, r: 0 }, tileId: '18' },
    { kind: 'PLACE_UNITS', position: { q: 0, r: 0 }, unitKey: 'space dock', ownerId: 'saar', count: 1 },
    { kind: 'SET_TILE', position: { q: 1, r: 0 }, tileId: '19' },
    { kind: 'PLACE_UNITS', position: { q: 1, r: 0 }, unitKey: 'space dock', ownerId: 'saar', count: 1, upgraded: true },
    { kind: 'SET_TILE', position: { q: 2, r: 0 }, tileId: '20' },
    { kind: 'PLACE_UNITS', position: { q: 2, r: 0 }, unitKey: 'space dock', ownerId: 'saar', count: 1 },
  ])

  const docks = spaceDockCountForPlayer(session.map, 'saar')
  assert.equal(docks.value, 3, 'Rowl Sarrig unlocks at 3 space docks wherever they sit')
  assert.equal(structuresForPlayer(session.map, 'saar').value.length, 3)

  // Structure objectives that explicitly require a planet must not be fooled.
  assert.equal(structuresOnPlanetsForPlayer(session.map, 'saar').value.length, 0)
})

test('objectives: Nomadic does not gate scoring on home-planet control', () => {
  const session = applyMutations(saarGame(), [
    { kind: 'ADD_TECHNOLOGY', playerId: 'saar', technologyId: 'technology:carrier-ii:general:base-game' },
  ])

  const evaluation = evaluatePublicObjective(session, 'saar', 'develop-weaponry')
  assert.notEqual(evaluation.status, undefined)
  assert.ok(
    !evaluation.missingFacts.some((fact) => fact.toLowerCase().includes('home system')),
    'Nomadic means home-system control is never a blocker for the Clan of Saar',
  )
})

test('objectives: a Saar space-area dock is not silently credited to a planet', () => {
  const session = applyMutations(saarGame(), [
    { kind: 'SET_TILE', position: { q: 0, r: 0 }, tileId: '18' },
    { kind: 'PLACE_UNITS', position: { q: 0, r: 0 }, unitKey: 'space dock', ownerId: 'saar', count: 1 },
  ])

  const evaluation = evaluatePublicObjective(session, 'saar', 'improve-infrastructure')
  assert.notEqual(evaluation.status, 'satisfied')
})

test('reminders: Scavenge surfaces the moment Saar takes a planet', () => {
  const session = saarGame()
  const groups = getReminders(session, 'take-control-planet')
  const available = groups.availableNow.map((reminder) => reminder.component.name)

  assert.ok(available.includes('Scavenge'), 'Scavenge is the single most-forgotten Saar effect')
  assert.ok(
    groups.availableNow.every((reminder) => reminder.timing.trim().length > 0),
    'timing must lead every reminder',
  )
})

test('reminders: Chaos Mapping surfaces at the start of a Saar action-phase turn', () => {
  const groups = getReminders(saarGame(), 'start-local-turn')
  const names = [...groups.availableNow, ...groups.youCouldAcquire].map((reminder) => reminder.component.name)
  assert.ok(names.includes('Chaos Mapping'))
})

test('reminders: Captain Mendosa triggers on another player\u2019s activation, Scavenge does not', () => {
  const groups = getReminders(saarGame(), 'another-activates-system')
  const names = groups.availableNow.map((reminder) => reminder.component.name)

  assert.ok(names.includes('Captain Mendosa'))
  assert.ok(!names.includes('Scavenge'))
})

test('combat: a Floating Factory in the space area never fights but is lost to blockade', async () => {
  const withoutDock = await simulateCombat(
    {
      mode: 'space',
      attacker: { factionId: 'saar', units: [{ unitKey: 'cruiser', count: 2 }] },
      defender: { factionId: 'jolnar', units: [{ unitKey: 'cruiser', count: 2 }] },
    },
    { simulations: 600, seed: 'saar-parity' },
  )

  const withDock = await simulateCombat(
    {
      mode: 'space',
      attacker: { factionId: 'saar', units: [{ unitKey: 'cruiser', count: 2 }, { unitKey: 'space dock', count: 1, upgraded: true }] },
      defender: { factionId: 'jolnar', units: [{ unitKey: 'cruiser', count: 2 }] },
    },
    { simulations: 600, seed: 'saar-parity' },
  )

  assert.equal(
    withDock.attackerWinProbability,
    withoutDock.attackerWinProbability,
    'a non-combatant structure must not change combat odds',
  )
})

test('combat: Son of Ragh brings anti-fighter barrage and sustain', async () => {
  const result = await simulateCombat(
    {
      mode: 'space',
      attacker: { factionId: 'saar', units: [{ unitKey: 'flagship', count: 1 }] },
      defender: { factionId: 'jolnar', units: [{ unitKey: 'fighter', count: 4 }] },
      preCombat: { antiFighterBarrage: true },
    },
    { simulations: 800, seed: 'ragh' },
  )

  assert.ok(result.attackerWinProbability > 0.5)
  assert.ok(result.applied.some((entry) => entry.includes('Son of Ragh')))
})

test('exploration: inherent faction abilities need no explicit recording', () => {
  const description = describeDeck('hazardous', {
    trait: 'hazardous',
    factionId: 'saar',
    hasMech: true,
    gainedPlanetControl: true,
    timing: 'explore-planet',
    components: [],
  })

  assert.ok(
    description.guidance.some((note) => `${note.title} ${note.message}`.toLowerCase().includes('trade good')),
    'Scavenge guidance must reach Saar through the shared modifier pipeline',
  )
})

test('exploration: the same implied-setup rule applies to other factions', () => {
  const nra = describeDeck('cultural', { trait: 'cultural', factionId: 'nra', hasMech: true, components: [] })
  const fragment = nra.outcomes.find((row) => row.outcome.id.includes('fragment'))

  assert.equal(nra.probabilityMode, 'draw-two-choose-one', 'Distant Suns is inherent to the Naaz-Rokha Alliance')
  assert.ok(fragment && Math.abs(fragment.probability - 0.7105) < 0.001)
})

test('exploration: Saar odds match every other faction without Distant Suns', () => {
  const saar = describeDeck('cultural', { trait: 'cultural', factionId: 'saar', hasMech: true })
  const sol = describeDeck('cultural', { trait: 'cultural', factionId: 'sol', hasMech: true })

  const fragment = (rows: typeof saar.outcomes): number =>
    rows.find((row) => row.outcome.id.includes('fragment'))?.probability ?? 0

  assert.equal(fragment(saar.outcomes), fragment(sol.outcomes))
})
