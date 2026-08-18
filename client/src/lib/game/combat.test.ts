import test from 'node:test'
import assert from 'node:assert/strict'
import { simulateCombat, type CombatInput } from './combat'

const samples = 12000
const tolerance = 0.025

function one(unitKey: string, extra: Record<string, unknown> = {}) {
  return [{ unitKey, count: 1, ...extra }]
}

function analyticSingleUnit(p: number) {
  const decisive = 1 - ((1 - p) ** 2)
  return {
    win: (p * (1 - p)) / decisive,
    draw: (p * p) / decisive,
  }
}

test('destroyer versus destroyer matches analytic probabilities', async () => {
  const result = await simulateCombat({
    mode: 'space',
    attacker: { units: one('destroyer') },
    defender: { units: one('destroyer') },
  }, { simulations: samples, seed: 'destroyer-analytic' })
  const expected = analyticSingleUnit(0.2)

  assert.ok(Math.abs(result.attackerWinProbability - expected.win) < tolerance, `${result.attackerWinProbability} vs ${expected.win}`)
  assert.ok(Math.abs(result.defenderWinProbability - expected.win) < tolerance, `${result.defenderWinProbability} vs ${expected.win}`)
  assert.ok(Math.abs(result.drawProbability - expected.draw) < tolerance, `${result.drawProbability} vs ${expected.draw}`)
})

test('fighter versus fighter matches analytic probabilities', async () => {
  const result = await simulateCombat({
    mode: 'space',
    attacker: { units: one('fighter') },
    defender: { units: one('fighter') },
  }, { simulations: samples, seed: 'fighter-analytic' })
  const expected = analyticSingleUnit(0.2)

  assert.ok(Math.abs(result.attackerWinProbability - expected.win) < tolerance)
  assert.ok(Math.abs(result.drawProbability - expected.draw) < tolerance)
})

test('seeded runs are exactly reproducible', async () => {
  const input: CombatInput = {
    mode: 'space',
    attacker: { factionId: 'saar', units: [{ unitKey: 'flagship', count: 1 }, { unitKey: 'fighter', count: 3 }] },
    defender: { units: [{ unitKey: 'cruiser', count: 2 }, { unitKey: 'fighter', count: 2 }] },
    preCombat: { antiFighterBarrage: true },
  }

  const a = await simulateCombat(input, { simulations: 500, seed: 'same-seed' })
  const b = await simulateCombat(input, { simulations: 500, seed: 'same-seed' })

  assert.deepEqual(a, b)
})

test('sustain damage measurably improves dreadnought outcomes', async () => {
  const withSustain = await simulateCombat({
    mode: 'space',
    attacker: { units: one('dreadnought') },
    defender: { units: [{ unitKey: 'cruiser', count: 2 }] },
  }, { simulations: samples, seed: 'sustain-on' })

  const sustainSpent = await simulateCombat({
    mode: 'space',
    attacker: { units: one('dreadnought', { damaged: 1 }) },
    defender: { units: [{ unitKey: 'cruiser', count: 2 }] },
  }, { simulations: samples, seed: 'sustain-on' })

  assert.ok(withSustain.attackerWinProbability > sustainSpent.attackerWinProbability + 0.2)
})

test('anti-fighter barrage kills fighters before round one', async () => {
  const result = await simulateCombat({
    mode: 'space',
    attacker: { units: [{ unitKey: 'destroyer', count: 4 }] },
    defender: { units: [{ unitKey: 'fighter', count: 1 }] },
    preCombat: { antiFighterBarrage: true },
  }, { simulations: 400, seed: 'afb-before-round' })

  assert.equal(result.attackerWinProbability, 1)
  assert.ok(result.expectedRounds < 0.5)
})

test('Jol-Nar Fragile lowers ground combat win rate', async () => {
  const fragile = await simulateCombat({
    mode: 'ground',
    attacker: { factionId: 'jolnar', units: [{ unitKey: 'infantry', count: 4 }] },
    defender: { units: [{ unitKey: 'infantry', count: 4 }] },
  }, { simulations: samples, seed: 'fragile' })

  const normal = await simulateCombat({
    mode: 'ground',
    attacker: { factionId: 'jolnar', ignoreFragile: true, units: [{ unitKey: 'infantry', count: 4 }] },
    defender: { units: [{ unitKey: 'infantry', count: 4 }] },
  }, { simulations: samples, seed: 'fragile' })

  assert.ok(fragile.attackerWinProbability < normal.attackerWinProbability - 0.1)
  assert.ok(fragile.applied.includes('attacker: Jol-Nar Fragile'))
})

test('survivor distribution is returned and accounts for all simulations', async () => {
  const result = await simulateCombat({
    mode: 'space',
    attacker: { units: [{ unitKey: 'fighter', count: 2 }] },
    defender: { units: [{ unitKey: 'fighter', count: 1 }] },
  }, { simulations: 700, seed: 'distribution' })

  assert.ok(result.survivorDistribution.length > 0)
  assert.equal(result.survivorDistribution.reduce((sum, item) => sum + item.count, 0), result.simulations)
})

test('unsupported or ambiguous effects produce warnings', async () => {
  const result = await simulateCombat({
    mode: 'space',
    attacker: { technologies: ['Duranium Armor', 'Assault Cannon'], units: one('dreadnought') },
    defender: { units: one('destroyer') },
  }, { simulations: 20, seed: 'warnings' })

  assert.ok(result.warnings.some((warning) => warning.includes('Duranium Armor')))
  assert.ok(result.warnings.some((warning) => warning.includes('Assault Cannon')))
})

test('cancellation returns partial labelled results', async () => {
  const controller = new AbortController()
  const result = await simulateCombat({
    mode: 'space',
    attacker: { units: [{ unitKey: 'fighter', count: 3 }] },
    defender: { units: [{ unitKey: 'fighter', count: 3 }] },
  }, {
    simulations: 1000,
    seed: 'cancel',
    chunkSize: 10,
    signal: controller.signal,
    onProgress: () => controller.abort(),
  })

  assert.equal(result.cancelled, true)
  assert.equal(result.partial, true)
  assert.ok(result.simulations > 0)
  assert.ok(result.simulations < 1000)
})

test('Son of Ragh anti-fighter barrage and sustain behave correctly', async () => {
  const saar = await simulateCombat({
    mode: 'space',
    attacker: { factionId: 'saar', units: one('flagship') },
    defender: { units: [{ unitKey: 'fighter', count: 4 }] },
    preCombat: { antiFighterBarrage: true },
  }, { simulations: samples, seed: 'ragh-afb' })

  const generic = await simulateCombat({
    mode: 'space',
    attacker: { units: [{ unitKey: 'flagship', count: 1 }] },
    defender: { units: [{ unitKey: 'fighter', count: 4 }] },
    preCombat: { antiFighterBarrage: true },
  }, { simulations: samples, seed: 'ragh-afb' })

  assert.ok(saar.attackerWinProbability > generic.attackerWinProbability + 0.25)
  assert.ok(saar.survivorDistribution.some((item) => item.composition.includes('Son of Ragh')))
})

test('Floating Factory II is a non-combatant space-area structure and is blockaded', async () => {
  const withFactory = await simulateCombat({
    mode: 'space',
    attacker: { factionId: 'saar', units: [{ unitKey: 'space dock', upgraded: true, count: 1 }, { unitKey: 'fighter', count: 1 }] },
    defender: { units: one('destroyer') },
  }, { simulations: samples, seed: 'floating-factory' })

  const withoutFactory = await simulateCombat({
    mode: 'space',
    attacker: { factionId: 'saar', units: [{ unitKey: 'fighter', count: 1 }] },
    defender: { units: one('destroyer') },
  }, { simulations: samples, seed: 'floating-factory' })

  assert.ok(Math.abs(withFactory.attackerWinProbability - withoutFactory.attackerWinProbability) < 0.001)
  assert.ok(withFactory.warnings.some((warning) => warning.includes('Floating Factory II')))

  const blockaded = await simulateCombat({
    mode: 'space',
    attacker: { factionId: 'saar', units: [{ unitKey: 'space dock', upgraded: true, count: 1 }] },
    defender: { units: one('destroyer') },
  }, { simulations: 20, seed: 'blockade' })

  assert.equal(blockaded.defenderWinProbability, 1)
  assert.ok(blockaded.survivorDistribution.every((item) => !item.composition.includes('Floating Factory')))
})

test('Scavenger Zeta fights in ground combat with sustain', async () => {
  const zeta = await simulateCombat({
    mode: 'ground',
    attacker: { factionId: 'saar', units: one('mech') },
    defender: { units: [{ unitKey: 'infantry', count: 2 }] },
  }, { simulations: samples, seed: 'zeta' })

  const infantry = await simulateCombat({
    mode: 'ground',
    attacker: { units: [{ unitKey: 'infantry', count: 1 }], combatModifier: 2 },
    defender: { units: [{ unitKey: 'infantry', count: 2 }] },
  }, { simulations: samples, seed: 'zeta' })

  assert.ok(zeta.attackerWinProbability > infantry.attackerWinProbability + 0.2)
  assert.ok(zeta.survivorDistribution.some((item) => item.composition.includes('Scavenger Zeta')))
})
