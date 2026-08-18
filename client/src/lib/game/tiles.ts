import type { HexCoord, HexTile, MapState, PlanetState, UnitPlacement } from '../session/types'
import { tileKey } from '../session/types'
import { adjacentSystems, distance, standardBoardPositions } from './hex'

export type Knowledge = 'known' | 'unknown'
export type PlanetTrait = 'cultural' | 'hazardous' | 'industrial'
export type TechnologyColor = 'blue' | 'green' | 'red' | 'yellow'
export type AnomalyKind = 'asteroid' | 'gravity-rift' | 'nebula' | 'supernova' | 'other'

export interface KnownValue<T> {
  knowledge: Knowledge
  value: T
  unknownReasons: string[]
}

export interface PlanetCatalogEntry {
  id: string
  name?: string
  trait?: PlanetTrait
  resources?: number
  influence?: number
  technologySpecialty?: TechnologyColor
  legendary?: boolean
  mecatol?: boolean
}

export interface TileCatalogEntry {
  tileId: string
  anomaly?: AnomalyKind
  homeSystemFactionId?: string
  mecatol?: boolean
  wormholes?: ('alpha' | 'beta' | 'gamma')[]
}

export interface MapQueryContext {
  planetCatalog?: readonly PlanetCatalogEntry[]
  tileCatalog?: readonly TileCatalogEntry[]
}

export interface BoardCompleteness {
  totalPositions: number
  recordedPositions: number
  knownTiles: number
  emptyPositions: number
  unknownPositions: number
  completenessRatio: number
}

export interface LocatedPlanet {
  tile: HexTile
  planet: PlanetState
  catalog?: PlanetCatalogEntry
}

export interface LocatedUnit {
  tile: HexTile
  planet?: PlanetState
  unit: UnitPlacement
  count: number
  location: 'space' | 'planet'
}

export interface SystemValue {
  tile: HexTile
  resources: KnownValue<number>
  influence: KnownValue<number>
}

export interface PlayerPlastic {
  playerId: string
  units: LocatedUnit[]
  total: number
  unknownReasons: string[]
}

function normalizeId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[Ωω]+/g, 'omega')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function known<T>(value: T): KnownValue<T> {
  return { knowledge: 'known', value, unknownReasons: [] }
}

function unknown<T>(value: T, reason: string): KnownValue<T> {
  return { knowledge: 'unknown', value, unknownReasons: [reason] }
}

function planetCatalogEntry(context: MapQueryContext | undefined, planetId: string): PlanetCatalogEntry | undefined {
  const normalized = normalizeId(planetId)
  return context?.planetCatalog?.find((planet) => normalizeId(planet.id) === normalized || (planet.name && normalizeId(planet.name) === normalized))
}

export function tileCatalogEntry(context: MapQueryContext | undefined, tile: HexTile): TileCatalogEntry | undefined {
  if (!tile.tileId) return undefined
  const normalized = normalizeId(tile.tileId)
  return context?.tileCatalog?.find((entry) => normalizeId(entry.tileId) === normalized)
}

export function completeness(map: MapState, positions: readonly HexCoord[] = standardBoardPositions()): BoardCompleteness {
  let knownTiles = 0
  let emptyPositions = 0
  let unknownPositions = 0

  for (const position of positions) {
    const tile = map.tiles[tileKey(position)]
    if (!tile) {
      unknownPositions += 1
    } else if (tile.knowledge === 'known') {
      knownTiles += 1
    } else if (tile.knowledge === 'empty') {
      emptyPositions += 1
    } else {
      unknownPositions += 1
    }
  }

  const totalPositions = positions.length
  return {
    totalPositions,
    recordedPositions: knownTiles + emptyPositions + unknownPositions,
    knownTiles,
    emptyPositions,
    unknownPositions,
    completenessRatio: totalPositions === 0 ? 1 : (knownTiles + emptyPositions) / totalPositions,
  }
}

export function knownTiles(map: MapState): HexTile[] {
  return Object.values(map.tiles).filter((tile) => tile.knowledge === 'known')
}

export function unknownTileReasons(map: MapState, positions: readonly HexCoord[] = standardBoardPositions()): string[] {
  const reasons: string[] = []
  for (const position of positions) {
    const tile = map.tiles[tileKey(position)]
    if (!tile || tile.knowledge === 'unknown') reasons.push(`System ${tileKey(position)} is not recorded`)
  }
  return reasons
}

export function allLocatedPlanets(map: MapState, context: MapQueryContext = {}): LocatedPlanet[] {
  return knownTiles(map).flatMap((tile) => tile.planets.map((planet) => ({
    tile,
    planet,
    catalog: planetCatalogEntry(context, planet.planetId),
  })))
}

export function systemsByPlanetTrait(map: MapState, trait: PlanetTrait, context: MapQueryContext = {}): KnownValue<HexTile[]> {
  const matches = allLocatedPlanets(map, context)
    .filter(({ catalog }) => catalog?.trait === trait)
    .map(({ tile }) => tile)
  const unique = new Map(matches.map((tile) => [tileKey(tile.position), tile]))
  const missing = allLocatedPlanets(map, context).some(({ catalog }) => !catalog?.trait)
  return missing ? unknown([...unique.values()], 'Some recorded planets have unknown trait data') : known([...unique.values()])
}

export function resourceInfluenceByPlanet(map: MapState, context: MapQueryContext = {}): KnownValue<Array<{ tile: HexTile, planet: PlanetState, resources: number, influence: number }>> {
  const values = allLocatedPlanets(map, context).map(({ tile, planet, catalog }) => ({
    tile,
    planet,
    resources: catalog?.resources ?? 0,
    influence: catalog?.influence ?? 0,
    known: catalog?.resources !== undefined && catalog?.influence !== undefined,
  }))
  const result = values.map(({ known: _known, ...value }) => value)
  return values.some((value) => !value.known) ? unknown(result, 'Some recorded planets have unknown resource or influence values') : known(result)
}

export function resourceInfluenceBySystem(map: MapState, context: MapQueryContext = {}): SystemValue[] {
  return knownTiles(map).map((tile) => {
    let resources = 0
    let influence = 0
    const missing: string[] = []
    for (const planet of tile.planets) {
      const catalog = planetCatalogEntry(context, planet.planetId)
      if (catalog?.resources === undefined || catalog.influence === undefined) {
        missing.push(`Planet ${planet.planetId} has unknown values`)
      } else {
        resources += catalog.resources
        influence += catalog.influence
      }
    }
    return {
      tile,
      resources: missing.length ? { knowledge: 'unknown', value: resources, unknownReasons: missing } : known(resources),
      influence: missing.length ? { knowledge: 'unknown', value: influence, unknownReasons: missing } : known(influence),
    }
  })
}

export function technologySpecialties(map: MapState, context: MapQueryContext = {}): KnownValue<LocatedPlanet[]> {
  const planets = allLocatedPlanets(map, context)
  const matches = planets.filter(({ catalog }) => catalog?.technologySpecialty)
  return planets.some(({ catalog }) => catalog && catalog.technologySpecialty === undefined)
    ? unknown(matches, 'Some recorded planets have no recorded technology-specialty data')
    : known(matches)
}

export function legendaryPlanets(map: MapState, context: MapQueryContext = {}): KnownValue<LocatedPlanet[]> {
  const planets = allLocatedPlanets(map, context)
  return known(planets.filter(({ catalog, planet }) => catalog?.legendary || normalizeId(planet.planetId) === 'mecatol-rex'))
}

export function wormholeSystems(map: MapState): HexTile[] {
  return knownTiles(map).filter((tile) => tile.tokens.some((token) => token.kind.endsWith('-wormhole')))
}

export function anomalySystems(map: MapState, context: MapQueryContext = {}): KnownValue<HexTile[]> {
  const matches = knownTiles(map).filter((tile) => tileCatalogEntry(context, tile)?.anomaly)
  const missing = knownTiles(map).some((tile) => tile.tileId && !tileCatalogEntry(context, tile))
  return missing ? unknown(matches, 'Some tile ids have unknown anomaly data') : known(matches)
}

export function mecatolRexSystem(map: MapState, context: MapQueryContext = {}): KnownValue<HexTile | undefined> {
  const found = knownTiles(map).find((tile) => tile.planets.some((planet) => normalizeId(planet.planetId) === 'mecatol-rex') || tileCatalogEntry(context, tile)?.mecatol)
  return found ? known(found) : unknown(undefined, 'Mecatol Rex system is not recorded')
}

export function homeSystems(map: MapState, context: MapQueryContext = {}): KnownValue<Array<{ factionId: string, tile: HexTile }>> {
  const matches = knownTiles(map)
    .map((tile) => ({ tile, factionId: tileCatalogEntry(context, tile)?.homeSystemFactionId }))
    .filter((entry): entry is { tile: HexTile, factionId: string } => Boolean(entry.factionId))
  const missing = knownTiles(map).some((tile) => tile.tileId && !tileCatalogEntry(context, tile))
  return missing ? unknown(matches, 'Some tile ids have unknown home-system data') : known(matches)
}

export function frontierTokenSystems(map: MapState): HexTile[] {
  return knownTiles(map).filter((tile) => tile.tokens.some((token) => token.kind === 'frontier'))
}

export function planetsWithAttachments(map: MapState, context: MapQueryContext = {}): LocatedPlanet[] {
  return allLocatedPlanets(map, context).filter(({ planet }) => planet.attachments.length > 0)
}

export function controlledPlanets(map: MapState, playerId: string, context: MapQueryContext = {}): KnownValue<LocatedPlanet[]> {
  const planets = allLocatedPlanets(map, context)
  const matches = planets.filter(({ planet }) => planet.controllerId === playerId)
  const missing = planets.filter(({ planet }) => planet.controllerId === undefined).map(({ planet }) => `Planet ${planet.planetId} has unknown controller`)
  return missing.length ? { knowledge: 'unknown', value: matches, unknownReasons: missing } : known(matches)
}

export function unitsForPlayer(map: MapState, playerId: string): PlayerPlastic {
  const units: LocatedUnit[] = []
  const unknownReasons: string[] = []
  for (const tile of knownTiles(map)) {
    for (const unit of tile.spaceUnits) {
      if (unit.ownerId === playerId) units.push({ tile, unit, count: unit.count, location: 'space' })
      if (!unit.ownerId) unknownReasons.push(`A ${unit.unitKey} in ${tileKey(tile.position)} has unknown owner`)
    }
    for (const planet of tile.planets) {
      for (const unit of planet.units) {
        if (unit.ownerId === playerId) units.push({ tile, planet, unit, count: unit.count, location: 'planet' })
        if (!unit.ownerId) unknownReasons.push(`A ${unit.unitKey} on ${planet.planetId} has unknown owner`)
      }
    }
  }
  return { playerId, units, total: units.reduce((sum, entry) => sum + entry.count, 0), unknownReasons }
}

export function structuresForPlayer(map: MapState, playerId: string): KnownValue<LocatedUnit[]> {
  const plastic = unitsForPlayer(map, playerId)
  const structures = plastic.units.filter(({ unit }) => unit.unitKey === 'space dock' || unit.unitKey === 'pds')
  return plastic.unknownReasons.length ? { knowledge: 'unknown', value: structures, unknownReasons: plastic.unknownReasons } : known(structures)
}

export function spaceDockCountForPlayer(map: MapState, playerId: string): KnownValue<number> {
  const structures = structuresForPlayer(map, playerId)
  return { ...structures, value: structures.value.filter(({ unit }) => unit.unitKey === 'space dock').reduce((sum, entry) => sum + entry.count, 0) }
}

export function structuresOnPlanetsForPlayer(map: MapState, playerId: string): KnownValue<LocatedUnit[]> {
  const structures = structuresForPlayer(map, playerId)
  return { ...structures, value: structures.value.filter((entry) => entry.location === 'planet') }
}

export function systemsAdjacentTo(map: MapState, landmark: HexCoord): HexTile[] {
  const adjacent = new Set(adjacentSystems(map, landmark).map(tileKey))
  return knownTiles(map).filter((tile) => adjacent.has(tileKey(tile.position)))
}

export function distanceFrom(map: MapState, origin: HexCoord): Array<{ tile: HexTile, distance: number }> {
  return knownTiles(map).map((tile) => ({ tile, distance: distance(origin, tile.position) }))
}

export function heatValue<T>(value: T, unknownReasons: string[] = []): KnownValue<T> {
  return unknownReasons.length ? { knowledge: 'unknown', value, unknownReasons } : known(value)
}
