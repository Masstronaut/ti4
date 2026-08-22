import { describe, expect, test } from 'vitest'

import { createRng } from '../src/lib/game/rng'
import {
  combatInputFromSession,
  defaultCasualtyPolicy,
  simulateCombat,
  type CombatInput,
  type CombatSimulationOptions,
} from '../src/lib/game/combat'
import { getUnitProfile, type UnitProfile } from '../src/lib/game/combatData'
import { createSession } from '../src/lib/session/schema'
import type { GameSession } from '../src/lib/session/types'

type CasualtySide = Parameters<typeof defaultCasualtyPolicy.chooseCasualties>[0]
type CasualtyCallContext = Parameters<typeof defaultCasualtyPolicy.chooseCasualties>[2]

const MIRROR_P = 0.2
const ANALYTIC_SAMPLES = 20000
const ANALYTIC_TOLERANCE = 0.02

function mirrorProbabilities(p: number) {
  const decisive = 1 - (1 - p) * (1 - p)
  return {
    win: (p * (1 - p)) / decisive,
    draw: (p * p) / decisive,
  }
}

function sim(input: CombatInput, options: Partial<CombatSimulationOptions> = {}) {
  return simulateCombat(input, { simulations: 2000, seed: 'combat-sim-test', ...options })
}

function one(unitKey: string, extra: Record<string, unknown> = {}) {
  return [{ unitKey, count: 1, ...extra }]
}

function profileFor(unitKey: string, options: { factionId?: string, upgraded?: boolean } = {}): UnitProfile {
  const profile = getUnitProfile(unitKey, options)
  if (!profile) throw new Error(`no unit profile for '${unitKey}'`)
  return profile
}

function fixtureUnit(id: number, unitKey: string, options: { factionId?: string, upgraded?: boolean, damaged?: boolean } = {}): CasualtySide['units'][number] {
  const profile = profileFor(unitKey, { factionId: options.factionId, upgraded: options.upgraded })
  return { key: profile.unitKey, profile, damaged: options.damaged ?? false, id }
}

function fixtureSide(units: CasualtySide['units']): CasualtySide {
  return {
    label: 'attacker',
    technologies: [],
    units,
    combatModifier: 0,
    groundCombatModifier: 0,
    rerollMisses: false,
    ignoreFragile: false,
    sustainCancels: 1,
  }
}

const spaceContext: CasualtyCallContext = { mode: 'space', side: 'attacker', opponentHasShips: true, warnings: [] }
const groundContext: CasualtyCallContext = { mode: 'ground', side: 'attacker', opponentHasShips: false, warnings: [] }

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const key of Reflect.ownKeys(value as Record<PropertyKey, unknown>)) {
      deepFreeze((value as Record<PropertyKey, unknown>)[key])
    }
  }
  return value
}

describe('seedable PRNG', () => {
  test('identical seeds produce bit-identical sequences', () => {
    const a = createRng('deterministic-seed')
    const b = createRng('deterministic-seed')
    for (let index = 0; index < 1000; index += 1) {
      expect(a.next()).toBe(b.next())
    }
  })

  test('numeric seeds are reproducible and different seeds diverge', () => {
    const a = createRng(42)
    const b = createRng(42)
    const c = createRng(43)
    for (let index = 0; index < 100; index += 1) {
      const value = a.next()
      expect(value).toBe(b.next())
      expect(value).not.toBe(c.next())
    }
  })

  test('rollDie stays within 1..sides', () => {
    const rng = createRng('dice-bounds')
    for (let index = 0; index < 500; index += 1) {
      const roll = rng.rollDie()
      expect(roll).toBeGreaterThanOrEqual(1)
      expect(roll).toBeLessThanOrEqual(10)
    }
  })
})

describe('reproducibility of simulations', () => {
  const input: CombatInput = {
    mode: 'space',
    attacker: { factionId: 'saar', units: [{ unitKey: 'flagship', count: 1 }, { unitKey: 'fighter', count: 3 }] },
    defender: { units: [{ unitKey: 'cruiser', count: 2 }, { unitKey: 'fighter', count: 2 }] },
    preCombat: { antiFighterBarrage: true },
  }

  test('same seed + forces + options give identical outcome distributions', async () => {
    const first = await simulateCombat(input, { simulations: 400, seed: 'bit-identical' })
    const second = await simulateCombat(input, { simulations: 400, seed: 'bit-identical' })
    expect(second).toEqual(first)
  })

  test('different seeds produce different samples', async () => {
    const a = await simulateCombat(input, { simulations: 400, seed: 'seed-a' })
    const b = await simulateCombat(input, { simulations: 400, seed: 'seed-b' })
    const differs = a.attackerWinProbability !== b.attackerWinProbability
      || a.defenderWinProbability !== b.defenderWinProbability
      || a.drawProbability !== b.drawProbability
      || JSON.stringify(a.survivorDistribution) !== JSON.stringify(b.survivorDistribution)
    expect(differs).toBe(true)
  })
})

describe('analytic validation', () => {
  test(`destroyer mirror approaches ${MIRROR_P} analytic probabilities`, async () => {
    const result = await simulateCombat({
      mode: 'space',
      attacker: { units: one('destroyer') },
      defender: { units: one('destroyer') },
    }, { simulations: ANALYTIC_SAMPLES, seed: 'destroyer-analytic-fix' })
    const expected = mirrorProbabilities(MIRROR_P)

    expect(Math.abs(result.attackerWinProbability - expected.win)).toBeLessThan(ANALYTIC_TOLERANCE)
    expect(Math.abs(result.defenderWinProbability - expected.win)).toBeLessThan(ANALYTIC_TOLERANCE)
    expect(Math.abs(result.drawProbability - expected.draw)).toBeLessThan(ANALYTIC_TOLERANCE)
  })

  test(`fighter mirror approaches ${MIRROR_P} analytic probabilities`, async () => {
    const result = await simulateCombat({
      mode: 'space',
      attacker: { units: one('fighter') },
      defender: { units: one('fighter') },
    }, { simulations: ANALYTIC_SAMPLES, seed: 'fighter-analytic-fix' })
    const expected = mirrorProbabilities(MIRROR_P)

    expect(Math.abs(result.attackerWinProbability - expected.win)).toBeLessThan(ANALYTIC_TOLERANCE)
    expect(Math.abs(result.defenderWinProbability - expected.win)).toBeLessThan(ANALYTIC_TOLERANCE)
    expect(Math.abs(result.drawProbability - expected.draw)).toBeLessThan(ANALYTIC_TOLERANCE)
  })
})

describe('round-based resolution in space and ground combat', () => {
  test('space combat resolves over one or more rounds with coherent probabilities', async () => {
    const result = await sim({
      mode: 'space',
      attacker: { units: [{ unitKey: 'cruiser', count: 2 }] },
      defender: { units: [{ unitKey: 'destroyer', count: 2 }] },
    })
    expect(result.expectedRounds).toBeGreaterThanOrEqual(1)
    expect(result.expectedRounds).toBeLessThan(100)
    expect(result.attackerWinProbability + result.defenderWinProbability + result.drawProbability).toBeCloseTo(1, 12)
  })

  test('ground combat resolves infantry round by round', async () => {
    const result = await sim({
      mode: 'ground',
      attacker: { units: [{ unitKey: 'infantry', count: 3 }] },
      defender: { units: [{ unitKey: 'infantry', count: 3 }] },
    })
    expect(result.expectedRounds).toBeGreaterThanOrEqual(1)
    expect(result.survivorDistribution.length).toBeGreaterThan(0)
    expect(result.survivorDistribution.some((entry) => entry.composition.includes('Infantry'))).toBe(true)
  })

  test('mechs fight on the ground and outperform plain infantry', async () => {
    const mech = await sim({
      mode: 'ground',
      attacker: { factionId: 'saar', units: one('mech') },
      defender: { units: [{ unitKey: 'infantry', count: 2 }] },
    }, { seed: 'zeta-ground' })
    const infantry = await sim({
      mode: 'ground',
      attacker: { units: one('infantry') },
      defender: { units: [{ unitKey: 'infantry', count: 2 }] },
    }, { seed: 'zeta-ground' })

    expect(mech.applied).toContain('attacker: Scavenger Zeta')
    expect(mech.attackerWinProbability).toBeGreaterThan(infantry.attackerWinProbability)
    expect(mech.survivorDistribution.some((entry) => entry.composition.includes('Scavenger Zeta'))).toBe(true)
  })

  test('units ineligible for the mode never fight: fighters-only ground battle is an instant draw', async () => {
    const result = await sim({
      mode: 'ground',
      attacker: { units: [{ unitKey: 'fighter', count: 2 }] },
      defender: { units: [{ unitKey: 'fighter', count: 2 }] },
    })
    expect(result.drawProbability).toBe(1)
    expect(result.expectedRounds).toBe(0)
  })
})

describe('multi-dice units, modifiers, and rerolls', () => {
  test('war sun triple dice crush a lone destroyer quickly', async () => {
    const result = await sim({
      mode: 'space',
      attacker: { units: one('war sun') },
      defender: { units: one('destroyer') },
    }, { seed: 'war-sun-dice' })

    expect(result.attackerWinProbability).toBeGreaterThan(0.97)
    expect(result.expectedRounds).toBeGreaterThanOrEqual(1)
    expect(result.expectedRounds).toBeLessThan(1.3)
    expect(result.survivorDistribution[0]?.side).toBe('attacker')
    expect(result.survivorDistribution[0]?.composition).toContain('War Sun')
  })

  test('combat modifiers shift an asymmetric duel as expected', async () => {
    const even = await sim({
      mode: 'space',
      attacker: { units: one('cruiser') },
      defender: { units: one('cruiser') },
    }, { seed: 'morale-duel', simulations: ANALYTIC_SAMPLES })
    const boosted = await sim({
      mode: 'space',
      attacker: { units: one('cruiser'), combatModifier: 1 },
      defender: { units: one('cruiser') },
    }, { seed: 'morale-duel', simulations: ANALYTIC_SAMPLES })
    const moraleApplied = await sim({
      mode: 'space',
      attacker: { technologies: ['Morale Boost'], units: one('cruiser') },
      defender: { units: one('cruiser') },
    }, { seed: 'morale-duel', simulations: ANALYTIC_SAMPLES })

    expect(Math.abs(even.attackerWinProbability - even.defenderWinProbability)).toBeLessThan(0.05)
    expect(boosted.attackerWinProbability - boosted.defenderWinProbability).toBeGreaterThan(0.1)
    expect(moraleApplied.applied).toContain('attacker: Morale Boost')
    expect(moraleApplied.attackerWinProbability).toBeCloseTo(boosted.attackerWinProbability, 10)
  })

  test('rerolls match their analytic mirror distribution', async () => {
    const rerolledP = 0.2 + 0.8 * 0.2
    const expected = mirrorProbabilities(rerolledP)
    const result = await simulateCombat({
      mode: 'space',
      attacker: { units: one('destroyer'), rerollMisses: true },
      defender: { units: one('destroyer'), rerollMisses: true },
    }, { simulations: ANALYTIC_SAMPLES, seed: 'reroll-mirror' })

    expect(Math.abs(result.attackerWinProbability - expected.win)).toBeLessThan(ANALYTIC_TOLERANCE)
    expect(Math.abs(result.drawProbability - expected.draw)).toBeLessThan(ANALYTIC_TOLERANCE)
  })

  test('rerolls improve odds against a non-rerolling opponent', async () => {
    const result = await sim({
      mode: 'space',
      attacker: { units: one('destroyer'), rerollMisses: true },
      defender: { units: one('destroyer') },
    }, { seed: 'reroll-asymmetry' })
    expect(result.attackerWinProbability).toBeGreaterThan(0.55)
  })

  test('upgraded destroyer anti-fighter barrage (3 dice at 6+) clears fighters faster than Destroyer I', async () => {
    const upgraded = await sim({
      mode: 'space',
      attacker: { technologies: ['destroyer-ii'], units: one('destroyer') },
      defender: { units: [{ unitKey: 'fighter', count: 2 }] },
      preCombat: { antiFighterBarrage: true },
    }, { seed: 'afb-dice' })
    const basic = await sim({
      mode: 'space',
      attacker: { units: one('destroyer') },
      defender: { units: [{ unitKey: 'fighter', count: 2 }] },
      preCombat: { antiFighterBarrage: true },
    }, { seed: 'afb-dice' })

    expect(upgraded.applied).toContain('attacker: Destroyer II')
    expect(upgraded.attackerWinProbability).toBeGreaterThan(basic.attackerWinProbability + 0.15)
  })

  test('space cannon pre-combat shots defend the system', async () => {
    const plain = await sim({
      mode: 'space',
      attacker: { units: one('fighter') },
      defender: { units: [{ unitKey: 'pds', upgraded: true, count: 1 }, { unitKey: 'fighter', count: 1 }] },
    }, { seed: 'pds-cannon' })
    const cannon = await sim({
      mode: 'space',
      attacker: { units: one('fighter') },
      defender: { units: [{ unitKey: 'pds', upgraded: true, count: 1 }, { unitKey: 'fighter', count: 1 }] },
      preCombat: { spaceCannon: true },
    }, { seed: 'pds-cannon' })

    expect(cannon.applied).toContain('defender: PDS II')
    expect(cannon.defenderWinProbability).toBeGreaterThan(plain.defenderWinProbability + 0.15)
  })

  test('bombardment softens ground defenders before round one', async () => {
    const plain = await sim({
      mode: 'ground',
      attacker: { units: [{ unitKey: 'dreadnought', count: 1 }, { unitKey: 'infantry', count: 1 }] },
      defender: { units: [{ unitKey: 'infantry', count: 2 }] },
    }, { seed: 'bombard' })
    const bombarded = await sim({
      mode: 'ground',
      attacker: { units: [{ unitKey: 'dreadnought', count: 1 }, { unitKey: 'infantry', count: 1 }] },
      defender: { units: [{ unitKey: 'infantry', count: 2 }] },
      preCombat: { bombardment: true },
    }, { seed: 'bombard' })

    expect(bombarded.attackerWinProbability).toBeGreaterThan(plain.attackerWinProbability + 0.05)
  })
})

describe('Jol-Nar Fragile', () => {
  test('Fragile lowers ground-combat odds and is listed as applied', async () => {
    const fragile = await sim({
      mode: 'ground',
      attacker: { factionId: 'jolnar', units: [{ unitKey: 'infantry', count: 4 }] },
      defender: { units: [{ unitKey: 'infantry', count: 4 }] },
    }, { seed: 'fragile-ground' })
    const normal = await sim({
      mode: 'ground',
      attacker: { factionId: 'jolnar', ignoreFragile: true, units: [{ unitKey: 'infantry', count: 4 }] },
      defender: { units: [{ unitKey: 'infantry', count: 4 }] },
    }, { seed: 'fragile-ground' })

    expect(fragile.applied).toContain('attacker: Jol-Nar Fragile')
    expect(normal.applied).not.toContain('attacker: Jol-Nar Fragile')
    expect(fragile.attackerWinProbability).toBeLessThan(normal.attackerWinProbability - 0.05)
    expect(fragile.defenderWinProbability).toBeGreaterThan(normal.defenderWinProbability)
  })

  test('Fragile does not apply to space combat', async () => {
    const input: CombatInput = {
      mode: 'space',
      attacker: { factionId: 'jolnar', units: [{ unitKey: 'cruiser', count: 2 }] },
      defender: { units: [{ unitKey: 'cruiser', count: 2 }] },
    }
    const fragile = await simulateCombat(input, { simulations: 800, seed: 'fragile-space' })
    const optedOut = await simulateCombat(
      { ...input, attacker: { ...input.attacker, ignoreFragile: true } },
      { simulations: 800, seed: 'fragile-space' },
    )
    expect(fragile.applied).not.toContain('attacker: Jol-Nar Fragile')
    expect(optedOut).toEqual(fragile)
  })
})

describe('sustain damage and casualty policy', () => {
  test('policy screens fighters before dreadnoughts', () => {
    const side = fixtureSide([fixtureUnit(1, 'fighter'), fixtureUnit(2, 'dreadnought')])
    const decisions = defaultCasualtyPolicy.chooseCasualties(side, 1, spaceContext)

    expect(decisions).toEqual([1])
    expect(side.units.map((unit) => unit.id)).toEqual([2])
    expect(side.units[0]?.damaged).toBe(false)
  })

  test('policy screens infantry before mechs and carriers before flagships', () => {
    const ground = fixtureSide([fixtureUnit(1, 'infantry'), fixtureUnit(2, 'mech', { factionId: 'saar' })])
    expect(defaultCasualtyPolicy.chooseCasualties(ground, 1, groundContext)).toEqual([1])
    expect(ground.units.map((unit) => unit.id)).toEqual([2])

    const space = fixtureSide([fixtureUnit(1, 'carrier'), fixtureUnit(2, 'flagship', { factionId: 'saar' })])
    expect(defaultCasualtyPolicy.chooseCasualties(space, 1, spaceContext)).toEqual([1])
    expect(space.units.map((unit) => unit.id)).toEqual([2])
  })

  test('policy sustains when value-preserving, then destroys the same unit once damaged', () => {
    const side = fixtureSide([fixtureUnit(1, 'destroyer'), fixtureUnit(2, 'dreadnought')])

    const first = defaultCasualtyPolicy.chooseCasualties(side, 1, spaceContext)
    expect(first).toEqual([2])
    const dreadnought = side.units.find((unit) => unit.id === 2)
    expect(dreadnought?.damaged).toBe(true)
    expect(side.units.map((unit) => unit.id)).toEqual([1, 2])

    const second = defaultCasualtyPolicy.chooseCasualties(side, 1, spaceContext)
    expect(second).toEqual([2])
    expect(side.units.map((unit) => unit.id)).toEqual([1])
  })

  test('a pre-damaged unit cannot sustain again and is destroyed', () => {
    const side = fixtureSide([fixtureUnit(7, 'dreadnought', { damaged: true })])
    const decisions = defaultCasualtyPolicy.chooseCasualties(side, 1, spaceContext)

    expect(decisions).toEqual([7])
    expect(side.units).toHaveLength(0)
  })

  test('multiple hits consume screens first and end in the preserved high-value unit', () => {
    const side = fixtureSide([fixtureUnit(1, 'fighter'), fixtureUnit(2, 'fighter'), fixtureUnit(3, 'dreadnought')])
    const decisions = defaultCasualtyPolicy.chooseCasualties(side, 3, spaceContext)

    expect(decisions).toEqual([1, 2, 3])
    expect(side.units).toHaveLength(1)
    expect(side.units[0]?.id).toBe(3)
    expect(side.units[0]?.damaged).toBe(true)
  })

  test('a fresh dreadnought sustains its way to better outcomes than a pre-damaged one', async () => {
    const fresh = await sim({
      mode: 'space',
      attacker: { units: one('dreadnought') },
      defender: { units: [{ unitKey: 'cruiser', count: 2 }] },
    }, { seed: 'sustain-state' })
    const spent = await sim({
      mode: 'space',
      attacker: { units: one('dreadnought', { damaged: 1 }) },
      defender: { units: [{ unitKey: 'cruiser', count: 2 }] },
    }, { seed: 'sustain-state' })

    expect(fresh.attackerWinProbability).toBeGreaterThan(spent.attackerWinProbability + 0.15)
    expect(fresh.survivorDistribution.some((entry) => entry.composition.includes('(damaged)'))).toBe(true)
  })
})

describe('result shape', () => {
  test('results expose probabilities, rounds, survivors, counts, timing, seed, error bounds, effects', async () => {
    const result = await simulateCombat({
      mode: 'space',
      attacker: { units: [{ unitKey: 'fighter', count: 2 }], assumptions: ['no retreats'] },
      defender: { units: one('fighter') },
    }, { simulations: 3000, seed: 'shape-check' })

    expect(result.simulations).toBe(3000)
    expect(result.requestedSimulations).toBe(3000)
    expect(result.attackerWinProbability).toBeGreaterThan(0.5)
    expect(result.defenderWinProbability).toBeLessThan(0.2)
    expect(result.attackerWinProbability + result.defenderWinProbability + result.drawProbability).toBeCloseTo(1, 12)
    expect(result.expectedRounds).toBeGreaterThan(0)
    expect(result.expectedAttackerSurvivingValue).toBeGreaterThan(0)
    expect(result.expectedDefenderSurvivingValue).toBeLessThan(0.1)
    expect(result.elapsedMs).toBeGreaterThanOrEqual(0)
    expect(result.seed).toBe('shape-check')
    expect(result.confidenceLevel).toBe(0.95)
    expect(typeof result.rulesVersion).toBe('string')
    expect(result.rulesVersion).toMatch(/^ti4-combat-sim-/)

    const phat = Math.max(result.attackerWinProbability, result.defenderWinProbability, result.drawProbability)
    expect(result.marginOfError).toBeCloseTo(1.96 * Math.sqrt((phat * (1 - phat)) / result.simulations), 10)
    expect(result.marginOfError).toBeGreaterThan(0)
    expect(result.marginOfError).toBeLessThan(0.03)

    expect(result.survivorDistribution.length).toBeGreaterThan(0)
    expect(result.survivorDistribution.reduce((sum, entry) => sum + entry.count, 0)).toBe(result.simulations)
    for (const entry of result.survivorDistribution) {
      expect(['attacker', 'defender', 'draw']).toContain(entry.side)
      expect(entry.probability).toBeCloseTo(entry.count / result.simulations, 12)
      expect(entry.composition.length).toBeGreaterThan(0)
    }
    expect(result.survivorDistribution[0]?.side).toBe('attacker')

    expect(result.applied).toContain('attacker: Fighter I')
    expect(result.applied).toContain('defender: Fighter I')
    expect(result.applied).toContain('assumption: no retreats')
    expect(result.warnings).toContain('Assumption: no retreats')
  })

  test('elapsed time is measured through the injected clock', async () => {
    let clock = 0
    const result = await simulateCombat({
      mode: 'space',
      attacker: { units: one('fighter') },
      defender: { units: one('fighter') },
    }, { simulations: 120, seed: 'clock', measureElapsedMs: true, now: () => ++clock })
    expect(result.elapsedMs).toBeGreaterThan(0)
  })
})

describe('warnings for unsupported effects and missing context', () => {
  test('unsupported technologies, unknown units, and assumptions all surface warnings', async () => {
    const result = await sim({
      mode: 'space',
      attacker: {
        technologies: ['Duranium Armor', 'Assault Cannon', 'Magen Defense Grid'],
        units: [{ unitKey: 'gilded loner', count: 1 }, { unitKey: 'dreadnought', count: 1 }],
        assumptions: ['no action cards'],
      },
      defender: { units: one('destroyer') },
    }, { seed: 'warnings-check', simulations: 50 })

    expect(result.warnings.some((warning) => warning.includes('Duranium Armor'))).toBe(true)
    expect(result.warnings.some((warning) => warning.includes('Assault Cannon'))).toBe(true)
    expect(result.warnings.some((warning) => warning.includes('Magen Defense Grid'))).toBe(true)
    expect(result.warnings.some((warning) => warning.includes('unsupported unit'))).toBe(true)
    expect(result.warnings.some((warning) => warning.includes('Assumption: no action cards'))).toBe(true)
  })
})

describe('cancellation and progress', () => {
  test('progress callbacks fire per chunk and complete monotonically', async () => {
    const completed: number[] = []
    const result = await simulateCombat({
      mode: 'space',
      attacker: { units: [{ unitKey: 'fighter', count: 3 }] },
      defender: { units: [{ unitKey: 'fighter', count: 3 }] },
    }, {
      simulations: 500,
      chunkSize: 50,
      seed: 'progress',
      onProgress: (progress) => completed.push(progress.completed),
    })

    expect(completed).toEqual([50, 100, 150, 200, 250, 300, 350, 400, 450, 500])
    expect(result.cancelled).toBe(false)
    expect(result.partial).toBe(false)
    expect(result.simulations).toBe(500)
  })

  test('aborting mid-run stops promptly at the next chunk boundary', async () => {
    const controller = new AbortController()
    let progressEvents = 0
    const result = await simulateCombat({
      mode: 'space',
      attacker: { units: [{ unitKey: 'fighter', count: 3 }] },
      defender: { units: [{ unitKey: 'fighter', count: 3 }] },
    }, {
      simulations: 5000,
      chunkSize: 25,
      seed: 'cancel-mid-run',
      signal: controller.signal,
      onProgress: () => {
        progressEvents += 1
        controller.abort()
      },
    })

    expect(progressEvents).toBe(1)
    expect(result.cancelled).toBe(true)
    expect(result.partial).toBe(true)
    expect(result.simulations).toBe(25)
    expect(result.requestedSimulations).toBe(5000)
    expect(result.attackerWinProbability + result.defenderWinProbability + result.drawProbability).toBeCloseTo(1, 12)
  })
})

describe('input immutability', () => {
  function sessionFixture(): GameSession {
    const session = createSession({
      name: 'Combat estimator',
      players: [
        { id: 'p1', name: 'One', factionId: 'naalu', isLocal: true },
        { id: 'p2', name: 'Two', factionId: 'jolnar' },
      ],
    })
    session.players[0].technologyIds = ['Morale Boost']
    return session
  }

  test('simulating from session state neither mutates nor throws on deep-frozen inputs', async () => {
    const session = sessionFixture()
    const input = combatInputFromSession(
      session,
      'p1',
      'p2',
      'space',
      [{ unitKey: 'fighter', count: 3 }],
      [{ unitKey: 'destroyer', count: 2 }],
    )

    deepFreeze(session)
    deepFreeze(input)
    const snapshot = JSON.stringify({ session, input })
    expect(Object.isFrozen(session.players[0])).toBe(true)
    expect(Object.isFrozen(input.attacker.units)).toBe(true)

    const result = await sim(input, { seed: 'frozen-input' })
    expect(JSON.stringify({ session, input })).toBe(snapshot)
    expect(result.simulations).toBe(2000)
    expect(result.applied).toContain('attacker: Morale Boost')
    expect(result.applied).toContain('attacker: Hybrid Crystal Fighter I')
  })
})

describe('faction units and upgrades apply automatically', () => {
  test('Naalu fighters use their faction profile without manual configuration', async () => {
    const base = await sim({
      mode: 'space',
      attacker: { units: one('fighter') },
      defender: { units: one('fighter') },
    }, { seed: 'naalu-auto' })
    const naalu = await sim({
      mode: 'space',
      attacker: { factionId: 'naalu', units: one('fighter') },
      defender: { units: one('fighter') },
    }, { seed: 'naalu-auto' })
    const upgraded = await sim({
      mode: 'space',
      attacker: { factionId: 'naalu', technologies: ['Naalu Hybrid Crystal Fighter II'], units: one('fighter') },
      defender: { units: one('fighter') },
    }, { seed: 'naalu-auto' })

    expect(base.applied).toContain('attacker: Fighter I')
    expect(naalu.applied).toContain('attacker: Hybrid Crystal Fighter I')
    expect(upgraded.applied).toContain('attacker: Hybrid Crystal Fighter II')
    expect(naalu.attackerWinProbability).toBeGreaterThan(base.attackerWinProbability + 0.04)
    expect(upgraded.attackerWinProbability).toBeGreaterThan(naalu.attackerWinProbability + 0.04)
  })

  test('Saar flagship resolves through its faction data', async () => {
    const result = await sim({
      mode: 'space',
      attacker: { factionId: 'saar', units: one('flagship') },
      defender: { units: [{ unitKey: 'fighter', count: 4 }] },
      preCombat: { antiFighterBarrage: true },
    }, { seed: 'saar-flagship-auto', simulations: 400 })
    expect(result.applied).toContain('attacker: Son of Ragh')
    expect(result.attackerWinProbability).toBeGreaterThan(0.5)
  })
})
