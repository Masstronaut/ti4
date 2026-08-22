import type { GameSession, PlayerState, UnitPlacement } from '../session/types'
import { createRng, type Rng } from './rng'
import {
  findCombatEffect,
  getUnitProfile,
  normalizeId,
  type CombatEffect,
  type CombatMode,
  type RollProfile,
  type UnitKey,
  type UnitProfile,
} from './combatData'

export type { CombatMode, UnitKey, UnitProfile } from './combatData'

export interface CombatUnitInput extends Partial<UnitPlacement> {
  unitKey: UnitKey | string
  count: number
  damaged?: number
  upgraded?: boolean
}

export interface CombatSideInput {
  playerId?: string
  factionId?: string
  technologies?: readonly string[]
  units: readonly CombatUnitInput[]
  combatModifier?: number
  groundCombatModifier?: number
  rerollMisses?: boolean
  ignoreFragile?: boolean
  assumptions?: readonly string[]
}

export interface CombatInput {
  mode: CombatMode
  attacker: CombatSideInput
  defender: CombatSideInput
  preCombat?: {
    antiFighterBarrage?: boolean
    bombardment?: boolean
    spaceCannon?: boolean
  }
  assumptions?: readonly string[]
}

interface CombatUnitState {
  key: UnitKey
  profile: UnitProfile
  damaged: boolean
  id: number
}

interface CombatSideState {
  label: 'attacker' | 'defender'
  playerId?: string
  factionId?: string
  technologies: string[]
  units: CombatUnitState[]
  combatModifier: number
  groundCombatModifier: number
  rerollMisses: boolean
  ignoreFragile: boolean
  sustainCancels: number
}

export interface CasualtyContext {
  mode: CombatMode
  side: 'attacker' | 'defender'
  opponentHasShips: boolean
  warnings: string[]
}

export interface CasualtyPolicy {
  chooseCasualties(side: CombatSideState, hits: number, context: CasualtyContext): number[]
}

export interface SurvivorComposition {
  side: 'attacker' | 'defender' | 'draw'
  composition: string
  count: number
  probability: number
}

export interface CombatProgress {
  completed: number
  total: number
  partial: CombatSimulationResult
}

export interface CombatSimulationOptions {
  simulations?: number
  seed?: string | number
  maxRounds?: number
  chunkSize?: number
  signal?: AbortSignal
  onProgress?: (progress: CombatProgress) => void
  casualtyPolicy?: CasualtyPolicy
  maxSurvivorCompositions?: number
  measureElapsedMs?: boolean
  now?: () => number
}

export interface CombatSimulationResult {
  attackerWinProbability: number
  defenderWinProbability: number
  drawProbability: number
  expectedRounds: number
  expectedAttackerSurvivingValue: number
  expectedDefenderSurvivingValue: number
  survivorDistribution: SurvivorComposition[]
  simulations: number
  requestedSimulations: number
  elapsedMs: number
  seed: string | number
  marginOfError: number
  confidenceLevel: 0.95
  cancelled: boolean
  partial: boolean
  applied: string[]
  warnings: string[]
  rulesVersion: string
}

interface SingleCombatResult {
  winner: 'attacker' | 'defender' | 'draw'
  rounds: number
  attackerUnits: CombatUnitState[]
  defenderUnits: CombatUnitState[]
  warnings: string[]
}

const rulesVersion = 'ti4-combat-sim-0.1.0'

function cloneProfileUnit(profile: UnitProfile, damaged: boolean, id: number): CombatUnitState {
  return { key: profile.unitKey, profile, damaged, id }
}

function expectedHits(profile: UnitProfile, modifier = 0): number {
  if (!profile.combat || !profile.isCombatant) return 0
  const needed = Math.min(10, Math.max(1, profile.combat.value - modifier))
  return ((11 - needed) / 10) * profile.combat.dice
}

function unitSortValue(unit: CombatUnitState, side: CombatSideState): number {
  const profile = unit.profile
  const fighterCount = side.units.filter((candidate) => candidate.key === 'fighter').length
  const capacityPressure = fighterCount > totalCapacity(side.units) && (profile.capacity ?? 0) > 0
  return (expectedHits(profile, side.combatModifier) * 10)
    + (profile.cost ?? 0)
    + profile.preservePriority
    + (profile.sustain && !unit.damaged ? 2 : 0)
    + (capacityPressure ? 8 : 0)
}

function totalCapacity(units: readonly CombatUnitState[]): number {
  return units.reduce((sum, unit) => sum + (unit.profile.capacity ?? 0), 0)
}

function sideHasCombatants(side: CombatSideState, mode: CombatMode): boolean {
  return side.units.some((unit) => isEligibleCombatant(unit, mode))
}

function sideHasShips(side: CombatSideState): boolean {
  return side.units.some((unit) => unit.profile.isShip)
}

function isEligibleCombatant(unit: CombatUnitState, mode: CombatMode): boolean {
  return unit.profile.isCombatant && unit.profile.modes.includes(mode) && Boolean(unit.profile.combat)
}

function livingValue(units: readonly CombatUnitState[]): number {
  return units.reduce((sum, unit) => sum + (unit.profile.cost ?? 0), 0)
}

const screenUnitKeys: readonly UnitKey[] = ['fighter', 'infantry', 'carrier']

function preservesExpectedValue(sustainCandidate: CombatUnitState, destroyCandidate: CombatUnitState | undefined, side: CombatSideState): boolean {
  if (!destroyCandidate || sustainCandidate.id === destroyCandidate.id) return true
  return expectedHits(sustainCandidate.profile, side.combatModifier) >= expectedHits(destroyCandidate.profile, side.combatModifier)
    || sustainCandidate.profile.preservePriority >= destroyCandidate.profile.preservePriority
}

export const defaultCasualtyPolicy: CasualtyPolicy = {
  chooseCasualties(side, hits, context) {
    const decisions: number[] = []

    for (let hit = 0; hit < hits; hit += 1) {
      const eligible = side.units.filter((unit) => isHitEligible(unit, context.mode))
      if (eligible.length === 0) break

      const fresh = eligible.filter((unit) => !unit.damaged)
      const byValue = fresh.slice().sort((a, b) => unitSortValue(a, side) - unitSortValue(b, side))
      const damaged = eligible.find((unit) => unit.damaged)
      const screen = byValue.find((unit) => screenUnitKeys.includes(unit.key))
      const cheapest = byValue[0]
      const sustainCandidate = fresh
        .filter((unit) => unit.profile.sustain)
        .sort((a, b) => unitSortValue(b, side) - unitSortValue(a, side))[0]

      if (damaged) {
        decisions.push(damaged.id)
        side.units = side.units.filter((unit) => unit.id !== damaged.id)
        continue
      }

      if (screen) {
        decisions.push(screen.id)
        side.units = side.units.filter((unit) => unit.id !== screen.id)
        continue
      }

      if (sustainCandidate && preservesExpectedValue(sustainCandidate, cheapest, side)) {
        decisions.push(sustainCandidate.id)
        sustainCandidate.damaged = true
        continue
      }

      if (cheapest) {
        decisions.push(cheapest.id)
        side.units = side.units.filter((unit) => unit.id !== cheapest.id)
      }
    }

    return decisions
  },
}

function isHitEligible(unit: CombatUnitState, mode: CombatMode): boolean {
  if (mode === 'space') return unit.profile.isShip && unit.profile.isCombatant
  return unit.profile.isCombatant && unit.profile.modes.includes('ground')
}

function applyHits(side: CombatSideState, opponent: CombatSideState, hits: number, mode: CombatMode, policy: CasualtyPolicy, warnings: string[]): void {
  const before = side.units.map((unit) => ({ ...unit }))
  const decisions = policy.chooseCasualties(side, hits, {
    mode,
    side: side.label,
    opponentHasShips: sideHasShips(opponent),
    warnings,
  })

  for (const id of decisions) {
    const current = side.units.find((unit) => unit.id === id)
    const original = before.find((unit) => unit.id === id)
    if (current && current.profile.sustain && !original?.damaged) {
      current.damaged = true
    } else if (current) {
      side.units = side.units.filter((unit) => unit.id !== id)
    }
  }

  enforceCapacity(side)
}

function enforceCapacity(side: CombatSideState): void {
  const fighters = side.units.filter((unit) => unit.key === 'fighter')
  const capacity = totalCapacity(side.units)
  if (capacity === 0) return

  const excess = fighters.length - capacity
  if (excess <= 0) return

  const fighterIds = fighters.slice(0, excess).map((unit) => unit.id)
  side.units = side.units.filter((unit) => !fighterIds.includes(unit.id))
}

function rollHits(rng: Rng, roll: RollProfile | undefined, modifier: number, rerollMisses: boolean): number {
  if (!roll) return 0

  let hits = 0
  const needed = Math.min(10, Math.max(1, roll.value - modifier))
  for (let die = 0; die < roll.dice; die += 1) {
    let value = rng.rollDie()
    if (value < needed && rerollMisses) value = rng.rollDie()
    if (value >= needed) hits += 1
  }
  return hits
}

function combatRolls(side: CombatSideState, mode: CombatMode, rng: Rng): number {
  const modifier = side.combatModifier + (mode === 'ground' ? side.groundCombatModifier : 0)
  return side.units.reduce((hits, unit) => {
    if (!isEligibleCombatant(unit, mode)) return hits
    return hits + rollHits(rng, unit.profile.combat, modifier, side.rerollMisses)
  }, 0)
}

function barrageHits(side: CombatSideState, rng: Rng): number {
  return side.units.reduce((hits, unit) => hits + rollHits(rng, unit.profile.antiFighterBarrage, side.combatModifier, side.rerollMisses), 0)
}

function abilityHits(side: CombatSideState, kind: 'bombardment' | 'spaceCannon', rng: Rng): number {
  return side.units.reduce((hits, unit) => hits + rollHits(rng, unit.profile[kind], side.combatModifier, side.rerollMisses), 0)
}

function destroyFighters(side: CombatSideState, hits: number): void {
  let remaining = hits
  side.units = side.units.filter((unit) => {
    if (unit.key !== 'fighter' || remaining <= 0) return true
    remaining -= 1
    return false
  })
}

function blockadeFloatingFactories(side: CombatSideState, opponent: CombatSideState): void {
  if (side.factionId !== 'saar') return
  if (sideHasShips(side) || !sideHasShips(opponent)) return

  side.units = side.units.filter((unit) => !(unit.key === 'space dock' && unit.profile.factionId === 'saar'))
}

function composition(units: readonly CombatUnitState[]): string {
  if (units.length === 0) return 'none'

  const counts = new Map<string, number>()
  for (const unit of units) {
    const key = `${unit.profile.name}${unit.damaged ? ' (damaged)' : ''}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }

  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, count]) => `${count} ${name}`)
    .join(' + ')
}

function normalizeTechnologies(technologies: readonly string[] = []): string[] {
  return technologies.map(normalizeId)
}

function sideFromInput(input: CombatSideInput, label: 'attacker' | 'defender', mode: CombatMode, warnings: string[], applied: Set<string>): CombatSideState {
  const technologies = normalizeTechnologies(input.technologies)
  const factionId = input.factionId ? normalizeId(input.factionId) : undefined
  const effects = technologies
    .map((technology) => findCombatEffect(technology))
    .filter((effect): effect is CombatEffect => Boolean(effect))

  let combatModifier = input.combatModifier ?? 0
  let groundCombatModifier = input.groundCombatModifier ?? 0
  let sustainCancels = 1

  if (factionId === 'jolnar' && mode === 'ground' && !input.ignoreFragile) {
    groundCombatModifier -= 1
    applied.add(`${label}: Jol-Nar Fragile`)
  }

  for (const effect of effects) {
    if (!effect.supported) {
      warnings.push(`${label}: ${effect.warning ?? `${effect.name} is not supported.`}`)
      continue
    }
    if (effect.appliesTo && !effect.appliesTo.includes(mode)) continue
    combatModifier += effect.combatModifier ?? 0
    groundCombatModifier += effect.groundCombatModifier ?? 0
    sustainCancels = effect.sustainCancels ?? sustainCancels
    applied.add(`${label}: ${effect.name}`)
  }

  const units: CombatUnitState[] = []
  let id = label === 'attacker' ? 1 : 1000000
  for (const placement of input.units) {
    if (placement.count <= 0) continue
    const profile = getUnitProfile(placement.unitKey, {
      factionId,
      upgraded: placement.upgraded,
      technologyIds: technologies,
    })

    if (!profile) {
      warnings.push(`${label}: unsupported unit '${placement.unitKey}' ignored.`)
      continue
    }

    if (profile.notes) {
      for (const note of profile.notes) warnings.push(`${label}: ${profile.name}: ${note}`)
    }
    applied.add(`${label}: ${profile.name}`)

    const damaged = Math.min(placement.damaged ?? 0, placement.count)
    for (let index = 0; index < placement.count; index += 1) {
      units.push(cloneProfileUnit(profile, index < damaged, id))
      id += 1
    }
  }

  for (const assumption of input.assumptions ?? []) {
    applied.add(`assumption: ${assumption}`)
    warnings.push(`Assumption: ${assumption}`)
  }

  return {
    label,
    playerId: input.playerId,
    factionId,
    technologies,
    units,
    combatModifier,
    groundCombatModifier,
    rerollMisses: input.rerollMisses ?? false,
    ignoreFragile: input.ignoreFragile ?? false,
    sustainCancels,
  }
}

function simulateSingle(input: CombatInput, rng: Rng, policy: CasualtyPolicy): SingleCombatResult {
  const warnings: string[] = []
  const applied = new Set<string>()
  const attacker = sideFromInput(input.attacker, 'attacker', input.mode, warnings, applied)
  const defender = sideFromInput(input.defender, 'defender', input.mode, warnings, applied)
  let rounds = 0

  if (input.assumptions) {
    for (const assumption of input.assumptions) warnings.push(`Assumption: ${assumption}`)
  }

  if (input.mode === 'space' && input.preCombat?.antiFighterBarrage) {
    const attackerHits = barrageHits(attacker, rng)
    const defenderHits = barrageHits(defender, rng)
    destroyFighters(defender, attackerHits)
    destroyFighters(attacker, defenderHits)
  }

  if (input.mode === 'ground' && input.preCombat?.bombardment) {
    applyHits(defender, attacker, abilityHits(attacker, 'bombardment', rng), input.mode, policy, warnings)
  }

  if (input.preCombat?.spaceCannon) {
    applyHits(attacker, defender, abilityHits(defender, 'spaceCannon', rng), input.mode, policy, warnings)
    applyHits(defender, attacker, abilityHits(attacker, 'spaceCannon', rng), input.mode, policy, warnings)
  }

  while (rounds < 100 && sideHasCombatants(attacker, input.mode) && sideHasCombatants(defender, input.mode)) {
    rounds += 1
    const attackerHits = combatRolls(attacker, input.mode, rng)
    const defenderHits = combatRolls(defender, input.mode, rng)
    applyHits(defender, attacker, attackerHits, input.mode, policy, warnings)
    applyHits(attacker, defender, defenderHits, input.mode, policy, warnings)
  }

  blockadeFloatingFactories(attacker, defender)
  blockadeFloatingFactories(defender, attacker)

  const attackerAlive = sideHasCombatants(attacker, input.mode)
  const defenderAlive = sideHasCombatants(defender, input.mode)
  const winner = attackerAlive && !defenderAlive
    ? 'attacker'
    : defenderAlive && !attackerAlive
      ? 'defender'
      : 'draw'

  return {
    winner,
    rounds,
    attackerUnits: attacker.units,
    defenderUnits: defender.units,
    warnings,
  }
}

function emptyResult(input: CombatInput, options: Required<Pick<CombatSimulationOptions, 'simulations' | 'seed'>>, elapsedMs: number, cancelled: boolean, applied: string[], warnings: string[]): CombatSimulationResult {
  return {
    attackerWinProbability: 0,
    defenderWinProbability: 0,
    drawProbability: 0,
    expectedRounds: 0,
    expectedAttackerSurvivingValue: 0,
    expectedDefenderSurvivingValue: 0,
    survivorDistribution: [],
    simulations: 0,
    requestedSimulations: options.simulations,
    elapsedMs,
    seed: options.seed,
    marginOfError: 0,
    confidenceLevel: 0.95,
    cancelled,
    partial: cancelled,
    applied,
    warnings,
    rulesVersion,
  }
}

function buildResult(
  input: CombatInput,
  seed: string | number,
  requested: number,
  elapsedMs: number,
  cancelled: boolean,
  results: SingleCombatResult[],
  maxSurvivorCompositions: number,
): CombatSimulationResult {
  if (results.length === 0) return emptyResult(input, { simulations: requested, seed }, elapsedMs, cancelled, [], [])

  const attackerWins = results.filter((result) => result.winner === 'attacker').length
  const defenderWins = results.filter((result) => result.winner === 'defender').length
  const draws = results.length - attackerWins - defenderWins
  const distribution = new Map<string, SurvivorComposition>()
  const warnings = new Set<string>()
  const applied = new Set<string>()

  sideFromInput(input.attacker, 'attacker', input.mode, [], applied)
  sideFromInput(input.defender, 'defender', input.mode, [], applied)
  for (const assumption of input.assumptions ?? []) applied.add(`assumption: ${assumption}`)

  for (const result of results) {
    for (const warning of result.warnings) warnings.add(warning)
    const survivingUnits = result.winner === 'attacker'
      ? result.attackerUnits
      : result.winner === 'defender'
        ? result.defenderUnits
        : [...result.attackerUnits, ...result.defenderUnits]
    const key = `${result.winner}|${composition(survivingUnits)}`
    const existing = distribution.get(key)
    if (existing) {
      existing.count += 1
      existing.probability = existing.count / results.length
    } else {
      distribution.set(key, {
        side: result.winner,
        composition: composition(survivingUnits),
        count: 1,
        probability: 1 / results.length,
      })
    }
  }

  const winProbability = Math.max(attackerWins, defenderWins, draws) / results.length
  return {
    attackerWinProbability: attackerWins / results.length,
    defenderWinProbability: defenderWins / results.length,
    drawProbability: draws / results.length,
    expectedRounds: results.reduce((sum, result) => sum + result.rounds, 0) / results.length,
    expectedAttackerSurvivingValue: results.reduce((sum, result) => sum + livingValue(result.attackerUnits), 0) / results.length,
    expectedDefenderSurvivingValue: results.reduce((sum, result) => sum + livingValue(result.defenderUnits), 0) / results.length,
    survivorDistribution: Array.from(distribution.values())
      .sort((a, b) => b.count - a.count || a.composition.localeCompare(b.composition))
      .slice(0, maxSurvivorCompositions),
    simulations: results.length,
    requestedSimulations: requested,
    elapsedMs,
    seed,
    marginOfError: 1.96 * Math.sqrt((winProbability * (1 - winProbability)) / results.length),
    confidenceLevel: 0.95,
    cancelled,
    partial: cancelled || results.length < requested,
    applied: Array.from(applied).sort(),
    warnings: Array.from(warnings).sort(),
    rulesVersion,
  }
}

export async function simulateCombat(input: CombatInput, options: CombatSimulationOptions = {}): Promise<CombatSimulationResult> {
  const simulations = options.simulations ?? 1000
  const seed = options.seed ?? 'ti4-combat-default-seed'
  const chunkSize = Math.max(1, options.chunkSize ?? 250)
  const policy = options.casualtyPolicy ?? defaultCasualtyPolicy
  const rng = createRng(seed)
  const started = options.measureElapsedMs ? (options.now ?? Date.now)() : 0
  const results: SingleCombatResult[] = []
  const maxSurvivorCompositions = options.maxSurvivorCompositions ?? Number.POSITIVE_INFINITY

  for (let index = 0; index < simulations; index += 1) {
    if (options.signal?.aborted) {
      const elapsed = options.measureElapsedMs ? (options.now ?? Date.now)() - started : 0
      return buildResult(input, seed, simulations, elapsed, true, results, maxSurvivorCompositions)
    }

    results.push(simulateSingle(input, rng, policy))

    if ((index + 1) % chunkSize === 0) {
      const elapsed = options.measureElapsedMs ? (options.now ?? Date.now)() - started : 0
      const partial = buildResult(input, seed, simulations, elapsed, false, results, maxSurvivorCompositions)
      options.onProgress?.({ completed: index + 1, total: simulations, partial })
      await Promise.resolve()
    }
  }

  const elapsed = options.measureElapsedMs ? (options.now ?? Date.now)() - started : 0
  return buildResult(input, seed, simulations, elapsed, false, results, maxSurvivorCompositions)
}

export function combatInputFromSession(
  session: GameSession,
  attackerId: string,
  defenderId: string,
  mode: CombatMode,
  attackerUnits: readonly CombatUnitInput[],
  defenderUnits: readonly CombatUnitInput[],
  overrides: { attacker?: Partial<CombatSideInput>, defender?: Partial<CombatSideInput> } = {},
): CombatInput {
  const attacker = playerSide(session.players.find((player) => player.id === attackerId), attackerUnits, overrides.attacker)
  const defender = playerSide(session.players.find((player) => player.id === defenderId), defenderUnits, overrides.defender)
  return { mode, attacker, defender }
}

function playerSide(player: PlayerState | undefined, units: readonly CombatUnitInput[], override: Partial<CombatSideInput> = {}): CombatSideInput {
  return {
    playerId: player?.id,
    factionId: player?.factionId,
    technologies: player?.technologyIds ?? [],
    units: units.map((unit) => ({ ...unit })),
    ...override,
  }
}
