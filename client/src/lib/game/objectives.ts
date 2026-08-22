import type { GameSession, HexTile, PlayerState, UnitPlacement } from '../session/types'
import { tileKey } from '../session/types'
import { areAdjacent, distance, standardBoardPositions } from './hex'
import type { MapQueryContext, PlanetCatalogEntry, TechnologyColor } from './tiles'
import { allLocatedPlanets, anomalySystems, controlledPlanets, mecatolRexSystem, spaceDockCountForPlayer, structuresForPlayer, structuresOnPlanetsForPlayer, unitsForPlayer, unknownTileReasons } from './tiles'
import { factionScoringAbilities, homePlanetDefinitions, normalizeObjectiveId, publicObjectiveById, publicObjectives, technologyDefinitions } from './objectiveData'
import type { ObjectiveRequirement, PublicObjectiveDefinition, TechnologyDefinition } from './objectiveData'

export type ObjectiveStatus = 'satisfied' | 'notSatisfied' | 'unknown'

export interface ObjectiveEvidenceItem {
  kind: 'technology' | 'planet' | 'system' | 'unit' | 'resource' | 'rule'
  id: string
  label: string
  value?: number | string
  positionKey?: string
}

export interface ObjectiveEvaluation {
  objective: PublicObjectiveDefinition
  playerId: string
  status: ObjectiveStatus
  recordedScored: boolean
  evidence: ObjectiveEvidenceItem[]
  remaining: string[]
  missingFacts: string[]
  highlightSystemKeys: string[]
}

export interface ObjectiveEvaluationContext extends MapQueryContext {
  boardPositions?: readonly { q: number, r: number }[]
}

const technologyColors = ['blue', 'green', 'red', 'yellow'] as const satisfies readonly TechnologyColor[]
const shipUnitKeys = new Set(['fighter', 'destroyer', 'cruiser', 'carrier', 'dreadnought', 'flagship', 'war sun'])
const nonFighterShipUnitKeys = new Set(['destroyer', 'cruiser', 'carrier', 'dreadnought', 'flagship', 'war sun'])

function normalizeId(value: string): string {
  return normalizeObjectiveId(value)
}

function playerById(session: GameSession, playerId: string): PlayerState {
  const player = session.players.find((candidate) => candidate.id === playerId)
  if (!player) throw new Error(`Unknown player ${playerId}`)
  return player
}

function technologyById(id: string): TechnologyDefinition | undefined {
  const normalized = normalizeId(id)
  return technologyDefinitions.find((technology) => technology.id === normalized || normalizeId(technology.name) === normalized)
}

function playerTechnologies(player: PlayerState): TechnologyDefinition[] {
  return player.technologyIds.map((id) => technologyById(id) ?? {
    id: normalizeId(id),
    name: id,
    unitUpgrade: /(^|-)ii$/.test(normalizeId(id)) || normalizeId(id).endsWith('war-sun') || normalizeId(id) === 'war-sun',
  })
}

function requiredCount(requirement: ObjectiveRequirement): number {
  return requirement.count ?? 1
}

function missingCountText(count: number, noun: string): string {
  if (count <= 0) return ''
  return `${count} more ${noun}`
}

function completionStatus(knownCount: number, need: number, missingFacts: string[]): ObjectiveStatus {
  if (knownCount >= need) return 'satisfied'
  return missingFacts.length > 0 ? 'unknown' : 'notSatisfied'
}

function uniqueSystemKeys(tiles: readonly HexTile[]): string[] {
  return [...new Set(tiles.map((tile) => tileKey(tile.position)))]
}

function planetLabel(planetId: string): string {
  return planetId
}

function planetCatalog(context: ObjectiveEvaluationContext, planetId: string): PlanetCatalogEntry | undefined {
  const normalized = normalizeId(planetId)
  return context.planetCatalog?.find((planet) => normalizeId(planet.id) === normalized || (planet.name && normalizeId(planet.name) === normalized))
}

function homeFactionForPlanet(planetId: string): string | undefined {
  const normalized = normalizeId(planetId)
  return homePlanetDefinitions.find((home) => home.planetIds.includes(normalized))?.factionId
}

function isHomePlanetForPlayer(planetId: string, player: PlayerState): boolean {
  if (!player.factionId) return false
  return homeFactionForPlanet(planetId) === normalizeId(player.factionId)
}

function isHomeSystemForPlayer(tile: HexTile, player: PlayerState): boolean {
  return tile.planets.some((planet) => isHomePlanetForPlayer(planet.planetId, player))
}

function otherHomeFaction(tile: HexTile, player: PlayerState): string | undefined {
  const playerFaction = player.factionId ? normalizeId(player.factionId) : undefined
  return tile.planets
    .map((planet) => homeFactionForPlanet(planet.planetId))
    .find((factionId) => factionId && factionId !== playerFaction)
}

export function canScoreObjectivesIgnoringHomeControl(player: PlayerState): boolean {
  const factionId = player.factionId ? normalizeId(player.factionId) : undefined
  return Boolean(factionId && factionScoringAbilities.some((ability) => ability.factionId === factionId && ability.ignoreHomePlanetControlForScoring))
}

export function homePlanetsControlledForScoring(session: GameSession, player: PlayerState): ObjectiveStatus {
  if (canScoreObjectivesIgnoringHomeControl(player)) return 'satisfied'
  if (!player.factionId) return 'unknown'

  const factionId = normalizeId(player.factionId)
  const homePlanets = homePlanetDefinitions.find((home) => home.factionId === factionId)?.planetIds ?? []
  if (!homePlanets.length) return 'unknown'

  let controlled = 0
  let missing = 0
  for (const { planet } of allLocatedPlanets(session.map)) {
    if (!homePlanets.includes(normalizeId(planet.planetId))) continue
    if (planet.controllerId === player.id) controlled += 1
    if (planet.controllerId === undefined) missing += 1
  }
  if (controlled === homePlanets.length) return 'satisfied'
  return missing > 0 ? 'unknown' : 'notSatisfied'
}

function unknownMapReasons(session: GameSession, context: ObjectiveEvaluationContext): string[] {
  const positions = context.boardPositions ?? Object.values(session.map.tiles).map((tile) => tile.position)
  return unknownTileReasons(session.map, positions)
}

function evaluateTechnologyColors(player: PlayerState, objective: PublicObjectiveDefinition): ObjectiveEvaluation {
  const perColorCount = objective.requirement.perColorCount ?? 1
  const colorSetCount = objective.requirement.colorSetCount ?? 1
  const technologies = playerTechnologies(player)
  const byColor = new Map<TechnologyColor, TechnologyDefinition[]>()
  for (const color of technologyColors) byColor.set(color, [])
  for (const technology of technologies) {
    if (technology.color) byColor.get(technology.color)?.push(technology)
  }

  const qualifyingColors = technologyColors.filter((color) => (byColor.get(color)?.length ?? 0) >= perColorCount)
  const evidence = qualifyingColors.flatMap((color) => (byColor.get(color) ?? []).slice(0, perColorCount).map((technology) => ({
    kind: 'technology' as const,
    id: technology.id,
    label: technology.name,
    value: color,
  })))
  const missingFacts = player.technologyKnowledge === 'partial' && qualifyingColors.length < colorSetCount ? ['Technology list is partial'] : []
  const status = completionStatus(qualifyingColors.length, colorSetCount, missingFacts)
  return finishEvaluation(objective, player, status, evidence, [missingCountText(colorSetCount - qualifyingColors.length, `technology color set with ${perColorCount}`)].filter(Boolean), missingFacts, [])
}

function evaluateUnitUpgrades(player: PlayerState, objective: PublicObjectiveDefinition): ObjectiveEvaluation {
  const need = requiredCount(objective.requirement)
  const upgrades = playerTechnologies(player).filter((technology) => technology.unitUpgrade)
  const missingFacts = player.technologyKnowledge === 'partial' && upgrades.length < need ? ['Technology list is partial'] : []
  const evidence = upgrades.map((technology) => ({
    kind: 'technology' as const,
    id: technology.id,
    label: technology.name,
    value: technology.unit ?? 'unit upgrade',
  }))
  return finishEvaluation(objective, player, completionStatus(upgrades.length, need, missingFacts), evidence, [missingCountText(need - upgrades.length, 'unit upgrade technology')].filter(Boolean), missingFacts, [])
}

function spendAvailable(session: GameSession, player: PlayerState, context: ObjectiveEvaluationContext): { evidence: ObjectiveEvidenceItem[], missingFacts: string[], values: { resources: number, influence: number, tradeGoods: number, commandTokens: number } } {
  const missingFacts: string[] = []
  let resources = 0
  let influence = 0
  const controlled = controlledPlanets(session.map, player.id, context)
  missingFacts.push(...controlled.unknownReasons)
  for (const { planet } of controlled.value) {
    const catalog = planetCatalog(context, planet.planetId)
    if (catalog?.resources === undefined || catalog.influence === undefined) {
      missingFacts.push(`Planet ${planet.planetId} has unknown resources or influence`)
    } else {
      resources += catalog.resources
      influence += catalog.influence
    }
  }
  const tradeGoods = player.tradeGoods ?? 0
  if (player.tradeGoods === undefined) missingFacts.push('Trade goods are not recorded')
  const commandTokens = (player.commandTokens?.tactics ?? 0) + (player.commandTokens?.strategy ?? 0)
  if (!player.commandTokens || player.commandTokens.tactics === undefined || player.commandTokens.strategy === undefined) missingFacts.push('Tactic and strategy command tokens are not fully recorded')
  return {
    values: { resources, influence, tradeGoods, commandTokens },
    missingFacts,
    evidence: [
      { kind: 'resource', id: 'resources', label: 'Available resources', value: resources },
      { kind: 'resource', id: 'influence', label: 'Available influence', value: influence },
      { kind: 'resource', id: 'trade-goods', label: 'Trade goods', value: tradeGoods },
      { kind: 'resource', id: 'command-tokens', label: 'Tactic/strategy tokens', value: commandTokens },
    ],
  }
}

function evaluateSpend(session: GameSession, player: PlayerState, objective: PublicObjectiveDefinition, context: ObjectiveEvaluationContext): ObjectiveEvaluation {
  const available = spendAvailable(session, player, context)
  const spend = objective.requirement.spend ?? {}
  const remaining: string[] = []
  let satisfied = true
  for (const [key, need] of Object.entries(spend) as Array<[keyof typeof available.values, number]>) {
    const missing = need - available.values[key]
    if (missing > 0) {
      satisfied = false
      remaining.push(missingCountText(missing, key.replace(/[A-Z]/g, (value) => ` ${value.toLowerCase()}`)))
    }
  }
  return finishEvaluation(objective, player, satisfied ? 'satisfied' : available.missingFacts.length ? 'unknown' : 'notSatisfied', available.evidence, remaining, available.missingFacts, [])
}

function evaluatePlanetCount(session: GameSession, player: PlayerState, objective: PublicObjectiveDefinition, context: ObjectiveEvaluationContext): ObjectiveEvaluation {
  const need = requiredCount(objective.requirement)
  const controlled = controlledPlanets(session.map, player.id, context)
  const missingFacts = [...controlled.unknownReasons]
  const matching = controlled.value.filter(({ planet, tile, catalog }) => {
    if (objective.requirement.kind === 'sameTraitPlanets') return Boolean(catalog?.trait)
    if (objective.requirement.kind === 'nonHomePlanets') return !isHomeSystemForPlayer(tile, player)
    if (objective.requirement.kind === 'technologySpecialtyPlanets') return Boolean(catalog?.technologySpecialty)
    if (objective.requirement.kind === 'attachmentPlanets') return planet.attachments.length > 0
    if (objective.requirement.kind === 'planetInAnotherHomeSystem') return Boolean(otherHomeFaction(tile, player))
    return false
  })

  if (objective.requirement.kind === 'sameTraitPlanets') {
    const byTrait = new Map<string, typeof matching>()
    for (const entry of matching) {
      const trait = entry.catalog?.trait ?? 'unknown'
      byTrait.set(trait, [...(byTrait.get(trait) ?? []), entry])
    }
    const best = [...byTrait.values()].sort((a, b) => b.length - a.length)[0] ?? []
    if (controlled.value.some(({ catalog }) => !catalog?.trait)) missingFacts.push('Some controlled planets have unknown trait data')
    const evidence = best.map(({ planet, tile }) => ({ kind: 'planet' as const, id: planet.planetId, label: planetLabel(planet.planetId), positionKey: tileKey(tile.position) }))
    return finishEvaluation(objective, player, completionStatus(best.length, need, missingFacts), evidence, [missingCountText(need - best.length, 'matching-trait planet')].filter(Boolean), missingFacts, uniqueSystemKeys(best.map(({ tile }) => tile)))
  }

  if (objective.requirement.kind === 'technologySpecialtyPlanets' && controlled.value.some(({ catalog }) => catalog && catalog.technologySpecialty === undefined)) {
    missingFacts.push('Some controlled planets have unknown technology-specialty data')
  }

  const evidence = matching.map(({ planet, tile }) => ({ kind: 'planet' as const, id: planet.planetId, label: planetLabel(planet.planetId), positionKey: tileKey(tile.position) }))
  return finishEvaluation(objective, player, completionStatus(matching.length, need, missingFacts), evidence, [missingCountText(need - matching.length, 'qualifying planet')].filter(Boolean), missingFacts, uniqueSystemKeys(matching.map(({ tile }) => tile)))
}

function evaluateStructures(session: GameSession, player: PlayerState, objective: PublicObjectiveDefinition): ObjectiveEvaluation {
  const need = requiredCount(objective.requirement)
  const source = objective.requirement.onPlanets ? structuresOnPlanetsForPlayer(session.map, player.id) : structuresForPlayer(session.map, player.id)
  const structures = source.value.filter((entry) => !objective.requirement.outsideHome || !isHomeSystemForPlayer(entry.tile, player))
  const count = structures.reduce((sum, entry) => sum + entry.count, 0)
  const missingFacts = [...source.unknownReasons]
  const spaceAreaExcluded = objective.requirement.onPlanets
    ? structuresForPlayer(session.map, player.id).value.filter((entry) => entry.location === 'space').length
    : 0
  if (spaceAreaExcluded) missingFacts.push('Space-area structures are recorded but this objective requires structures on planets')
  const evidence = structures.map((entry) => ({
    kind: 'unit' as const,
    id: entry.unit.id,
    label: `${entry.unit.unitKey}${entry.location === 'space' ? ' in space area' : ` on ${entry.planet?.planetId ?? 'planet'}`}`,
    value: entry.count,
    positionKey: tileKey(entry.tile.position),
  }))
  return finishEvaluation(objective, player, completionStatus(count, need, missingFacts), evidence, [missingCountText(need - count, objective.requirement.onPlanets ? 'planetary structure' : 'structure')].filter(Boolean), missingFacts, uniqueSystemKeys(structures.map((entry) => entry.tile)))
}

function playerHasAnyUnitInTile(tile: HexTile, playerId: string): boolean {
  return tile.spaceUnits.some((unit) => unit.ownerId === playerId && unit.count > 0) || tile.planets.some((planet) => planet.units.some((unit) => unit.ownerId === playerId && unit.count > 0))
}

function playerUnitsInTile(tile: HexTile, playerId: string): UnitPlacement[] {
  return [
    ...tile.spaceUnits,
    ...tile.planets.flatMap((planet) => planet.units),
  ].filter((unit) => unit.ownerId === playerId && unit.count > 0)
}

function evaluateShipsAdjacentToMecatol(session: GameSession, player: PlayerState, objective: PublicObjectiveDefinition, context: ObjectiveEvaluationContext): ObjectiveEvaluation {
  const need = requiredCount(objective.requirement)
  const mecatol = mecatolRexSystem(session.map, context)
  if (!mecatol.value) return finishEvaluation(objective, player, 'unknown', [], [], mecatol.unknownReasons, [])
  const matching = Object.values(session.map.tiles).filter((tile) => tile.knowledge === 'known' && areAdjacent(session.map, tile.position, mecatol.value!.position) && tile.spaceUnits.some((unit) => unit.ownerId === player.id && shipUnitKeys.has(unit.unitKey) && unit.count > 0))
  const missingFacts = unknownMapReasons(session, context)
  const evidence = matching.map((tile) => ({ kind: 'system' as const, id: tileKey(tile.position), label: `System ${tileKey(tile.position)}`, positionKey: tileKey(tile.position) }))
  return finishEvaluation(objective, player, completionStatus(matching.length, need, missingFacts), evidence, [missingCountText(need - matching.length, 'adjacent system with ships')].filter(Boolean), missingFacts, uniqueSystemKeys(matching))
}

function evaluateUnitSystems(session: GameSession, player: PlayerState, objective: PublicObjectiveDefinition, context: ObjectiveEvaluationContext): ObjectiveEvaluation {
  const need = requiredCount(objective.requirement)
  const matching = Object.values(session.map.tiles).filter((tile) => tile.knowledge === 'known' && playerHasAnyUnitInTile(tile, player.id) && tile.planets.length === 0)
  const missingFacts = unknownMapReasons(session, context)
  const evidence = matching.map((tile) => ({ kind: 'system' as const, id: tileKey(tile.position), label: `System ${tileKey(tile.position)}`, positionKey: tileKey(tile.position) }))
  return finishEvaluation(objective, player, completionStatus(matching.length, need, missingFacts), evidence, [missingCountText(need - matching.length, 'empty system with units')].filter(Boolean), missingFacts, uniqueSystemKeys(matching))
}

function isLandmarkSystem(tile: HexTile, context: ObjectiveEvaluationContext): boolean {
  const hasMecatol = tile.planets.some((planet) => normalizeId(planet.planetId) === 'mecatol-rex')
  const hasLegendary = tile.planets.some((planet) => planetCatalog(context, planet.planetId)?.legendary)
  const hasAnomaly = anomalySystems({ tiles: { [tileKey(tile.position)]: tile } }, context).value.length > 0
  return hasMecatol || hasLegendary || hasAnomaly
}

function evaluateLandmarkUnits(session: GameSession, player: PlayerState, objective: PublicObjectiveDefinition, context: ObjectiveEvaluationContext): ObjectiveEvaluation {
  const need = requiredCount(objective.requirement)
  const matching = Object.values(session.map.tiles).filter((tile) => tile.knowledge === 'known' && playerHasAnyUnitInTile(tile, player.id) && isLandmarkSystem(tile, context))
  const missingFacts = unknownMapReasons(session, context)
  const evidence = matching.map((tile) => ({ kind: 'system' as const, id: tileKey(tile.position), label: `Landmark system ${tileKey(tile.position)}`, positionKey: tileKey(tile.position) }))
  return finishEvaluation(objective, player, completionStatus(matching.length, need, missingFacts), evidence, [missingCountText(need - matching.length, 'landmark system with units')].filter(Boolean), missingFacts, uniqueSystemKeys(matching))
}

function evaluateEdgeUnits(session: GameSession, player: PlayerState, objective: PublicObjectiveDefinition, context: ObjectiveEvaluationContext): ObjectiveEvaluation {
  const need = requiredCount(objective.requirement)
  const positions = context.boardPositions ?? standardBoardPositions()
  const maxDistance = Math.max(...positions.map((position) => distance({ q: 0, r: 0 }, position)))
  const matching = Object.values(session.map.tiles).filter((tile) => tile.knowledge === 'known' && distance({ q: 0, r: 0 }, tile.position) === maxDistance && !isHomeSystemForPlayer(tile, player) && playerHasAnyUnitInTile(tile, player.id))
  const missingFacts = unknownMapReasons(session, context)
  const evidence = matching.map((tile) => ({ kind: 'system' as const, id: tileKey(tile.position), label: `Edge system ${tileKey(tile.position)}`, positionKey: tileKey(tile.position) }))
  return finishEvaluation(objective, player, completionStatus(matching.length, need, missingFacts), evidence, [missingCountText(need - matching.length, 'edge system with units')].filter(Boolean), missingFacts, uniqueSystemKeys(matching))
}

function evaluateNonFighterShips(session: GameSession, player: PlayerState, objective: PublicObjectiveDefinition, context: ObjectiveEvaluationContext): ObjectiveEvaluation {
  const need = requiredCount(objective.requirement)
  const systems = Object.values(session.map.tiles).filter((tile) => tile.knowledge === 'known')
  const counts = systems.map((tile) => ({
    tile,
    count: tile.spaceUnits.filter((unit) => unit.ownerId === player.id && nonFighterShipUnitKeys.has(unit.unitKey)).reduce((sum, unit) => sum + unit.count, 0),
  }))
  const best = counts.sort((a, b) => b.count - a.count)[0]
  const missingFacts = unknownMapReasons(session, context)
  const evidence = best && best.count > 0 ? [{ kind: 'system' as const, id: tileKey(best.tile.position), label: `System ${tileKey(best.tile.position)}`, value: best.count, positionKey: tileKey(best.tile.position) }] : []
  return finishEvaluation(objective, player, completionStatus(best?.count ?? 0, need, missingFacts), evidence, [missingCountText(need - (best?.count ?? 0), 'non-fighter ship in one system')].filter(Boolean), missingFacts, best && best.count > 0 ? [tileKey(best.tile.position)] : [])
}

function evaluateFlagshipOrWarSun(session: GameSession, player: PlayerState, objective: PublicObjectiveDefinition, context: ObjectiveEvaluationContext): ObjectiveEvaluation {
  const units = unitsForPlayer(session.map, player.id).units.filter(({ unit }) => unit.unitKey === 'flagship' || unit.unitKey === 'war sun')
  const evidence = units.map((entry) => ({ kind: 'unit' as const, id: entry.unit.id, label: entry.unit.unitKey, value: entry.count, positionKey: tileKey(entry.tile.position) }))
  const missingFacts = units.length ? [] : unknownMapReasons(session, context)
  return finishEvaluation(objective, player, units.length ? 'satisfied' : completionStatus(0, 1, missingFacts), evidence, units.length ? [] : ['flagship or war sun on the game board'], missingFacts, uniqueSystemKeys(units.map((entry) => entry.tile)))
}

function evaluateFlagshipOrWarSunAtLandmark(session: GameSession, player: PlayerState, objective: PublicObjectiveDefinition, context: ObjectiveEvaluationContext): ObjectiveEvaluation {
  const units = unitsForPlayer(session.map, player.id).units.filter(({ unit, tile }) => (unit.unitKey === 'flagship' || unit.unitKey === 'war sun') && (isLandmarkSystem(tile, context) || Boolean(otherHomeFaction(tile, player))))
  const evidence = units.map((entry) => ({ kind: 'unit' as const, id: entry.unit.id, label: entry.unit.unitKey, value: entry.count, positionKey: tileKey(entry.tile.position) }))
  return finishEvaluation(objective, player, units.length ? 'satisfied' : 'notSatisfied', evidence, units.length ? [] : ['flagship or war sun in Mecatol Rex or another home system'], [], uniqueSystemKeys(units.map((entry) => entry.tile)))
}

function evaluateMorePlanetsThanNeighbors(session: GameSession, player: PlayerState, objective: PublicObjectiveDefinition, context: ObjectiveEvaluationContext): ObjectiveEvaluation {
  const controlled = controlledPlanets(session.map, player.id, context)
  const playerCount = controlled.value.length
  const beaten = session.players.filter((other) => other.id !== player.id).filter((other) => playerCount > controlledPlanets(session.map, other.id, context).value.length)
  const missingFacts = controlled.unknownReasons.length ? controlled.unknownReasons : []
  const need = requiredCount(objective.requirement)
  const evidence = beaten.map((other) => ({ kind: 'rule' as const, id: other.id, label: `More planets than ${other.name ?? other.id}` }))
  return finishEvaluation(objective, player, completionStatus(beaten.length, need, missingFacts), evidence, [missingCountText(need - beaten.length, 'neighbor surpassed')].filter(Boolean), missingFacts, [])
}

function evaluatePlanetsAdjacentToDifferentHomes(session: GameSession, player: PlayerState, objective: PublicObjectiveDefinition, context: ObjectiveEvaluationContext): ObjectiveEvaluation {
  const need = requiredCount(objective.requirement)
  const controlled = controlledPlanets(session.map, player.id, context)
  const byFaction = new Map<string, typeof controlled.value[number]>()
  for (const entry of controlled.value) {
    const adjacentHomes = Object.values(session.map.tiles)
      .filter((tile) => tile.knowledge === 'known' && (tileKey(tile.position) === tileKey(entry.tile.position) || areAdjacent(session.map, entry.tile.position, tile.position)))
      .map((tile) => otherHomeFaction(tile, player))
      .filter((factionId): factionId is string => Boolean(factionId))
    const factionId = adjacentHomes.find((candidate) => !byFaction.has(candidate))
    if (factionId) byFaction.set(factionId, entry)
  }
  const entries = [...byFaction.values()]
  const evidence = entries.map(({ planet, tile }) => ({ kind: 'planet' as const, id: planet.planetId, label: planet.planetId, positionKey: tileKey(tile.position) }))
  return finishEvaluation(objective, player, completionStatus(entries.length, need, controlled.unknownReasons), evidence, [missingCountText(need - entries.length, 'planet by different other home system')].filter(Boolean), controlled.unknownReasons, uniqueSystemKeys(entries.map(({ tile }) => tile)))
}

function finishEvaluation(objective: PublicObjectiveDefinition, player: PlayerState, status: ObjectiveStatus, evidence: ObjectiveEvidenceItem[], remaining: string[], missingFacts: string[], highlightSystemKeys: string[]): ObjectiveEvaluation {
  return {
    objective,
    playerId: player.id,
    status,
    recordedScored: player.scoredObjectiveIds.map(normalizeId).includes(objective.id),
    evidence,
    remaining,
    missingFacts: [...new Set(missingFacts)].filter(Boolean),
    highlightSystemKeys: [...new Set(highlightSystemKeys)],
  }
}

export function evaluatePublicObjective(session: GameSession, playerId: string, objectiveId: string, context: ObjectiveEvaluationContext = {}): ObjectiveEvaluation {
  const player = playerById(session, playerId)
  const objective = publicObjectiveById.get(normalizeId(objectiveId))
  if (!objective) throw new Error(`Unknown public objective ${objectiveId}`)

  switch (objective.requirement.kind) {
    case 'technologyColorSets':
      return evaluateTechnologyColors(player, objective)
    case 'unitUpgradeTechnologies':
      return evaluateUnitUpgrades(player, objective)
    case 'spend':
      return evaluateSpend(session, player, objective, context)
    case 'sameTraitPlanets':
    case 'nonHomePlanets':
    case 'technologySpecialtyPlanets':
    case 'attachmentPlanets':
    case 'planetInAnotherHomeSystem':
      return evaluatePlanetCount(session, player, objective, context)
    case 'structures':
      return evaluateStructures(session, player, objective)
    case 'shipsAdjacentToMecatol':
      return evaluateShipsAdjacentToMecatol(session, player, objective, context)
    case 'unitSystemsWithoutPlanets':
      return evaluateUnitSystems(session, player, objective, context)
    case 'landmarkSystemsWithUnits':
      return evaluateLandmarkUnits(session, player, objective, context)
    case 'edgeSystemsWithUnits':
      return evaluateEdgeUnits(session, player, objective, context)
    case 'nonFighterShipsInSystem':
      return evaluateNonFighterShips(session, player, objective, context)
    case 'flagshipOrWarSun':
      return evaluateFlagshipOrWarSun(session, player, objective, context)
    case 'flagshipOrWarSunAtLandmark':
      return evaluateFlagshipOrWarSunAtLandmark(session, player, objective, context)
    case 'morePlanetsThanNeighbors':
      return evaluateMorePlanetsThanNeighbors(session, player, objective, context)
    case 'planetsAdjacentToDifferentHomeSystems':
      return evaluatePlanetsAdjacentToDifferentHomes(session, player, objective, context)
    default: {
      const exhaustiveCheck: never = objective.requirement.kind
      throw new Error(`Unsupported requirement ${exhaustiveCheck}`)
    }
  }
}

export function evaluateAllPublicObjectives(session: GameSession, playerId: string, context: ObjectiveEvaluationContext = {}): ObjectiveEvaluation[] {
  return publicObjectives.map((objective) => evaluatePublicObjective(session, playerId, objective.id, context))
}

export function spaceDockCount(session: GameSession, playerId: string): ReturnType<typeof spaceDockCountForPlayer> {
  return spaceDockCountForPlayer(session.map, playerId)
}
