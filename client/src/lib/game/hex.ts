import type { HexCoord, MapState, TokenKind } from '../session/types'
import { tileKey } from '../session/types'

export interface CubeCoord {
  x: number
  y: number
  z: number
}

export interface PixelPoint {
  x: number
  y: number
}

export interface HexPixelOptions {
  size: number
  origin?: PixelPoint
}

export type AdjacencyState = 'adjacent' | 'notAdjacent' | 'unknown'

export const hexDirections = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
] as const satisfies readonly HexCoord[]

const wormholeTokenKinds = ['alpha-wormhole', 'beta-wormhole', 'gamma-wormhole'] as const satisfies readonly TokenKind[]

export type WormholeTokenKind = (typeof wormholeTokenKinds)[number]

function add(a: HexCoord, b: HexCoord): HexCoord {
  return { q: a.q + b.q, r: a.r + b.r }
}

function scale(c: HexCoord, factor: number): HexCoord {
  return { q: c.q * factor, r: c.r * factor }
}

export function toCube(coord: HexCoord): CubeCoord {
  return { x: coord.q, y: -coord.q - coord.r, z: coord.r }
}

export function fromCube(cube: CubeCoord): HexCoord {
  return { q: cube.x, r: cube.z }
}

export function distance(a: HexCoord, b: HexCoord): number {
  const ac = toCube(a)
  const bc = toCube(b)
  return Math.max(Math.abs(ac.x - bc.x), Math.abs(ac.y - bc.y), Math.abs(ac.z - bc.z))
}

export function neighbors(coord: HexCoord): HexCoord[] {
  return hexDirections.map((direction) => add(coord, direction))
}

export function ring(center: HexCoord, radius: number): HexCoord[] {
  if (radius < 0) return []
  if (radius === 0) return [{ ...center }]

  const results: HexCoord[] = []
  let cursor = add(center, scale(hexDirections[4], radius))
  for (const direction of hexDirections) {
    for (let step = 0; step < radius; step += 1) {
      results.push(cursor)
      cursor = add(cursor, direction)
    }
  }
  return results
}

export function spiral(center: HexCoord, radius: number): HexCoord[] {
  const results: HexCoord[] = []
  for (let currentRadius = 0; currentRadius <= radius; currentRadius += 1) {
    results.push(...ring(center, currentRadius))
  }
  return results
}

export function hexToPixel(coord: HexCoord, options: HexPixelOptions): PixelPoint {
  const origin = options.origin ?? { x: 0, y: 0 }
  return {
    x: origin.x + options.size * 1.5 * coord.q,
    y: origin.y + options.size * Math.sqrt(3) * (coord.r + coord.q / 2),
  }
}

function roundFractionalHex(q: number, r: number): HexCoord {
  let x = q
  let z = r
  let y = -x - z

  let rx = Math.round(x)
  let ry = Math.round(y)
  let rz = Math.round(z)

  const xDiff = Math.abs(rx - x)
  const yDiff = Math.abs(ry - y)
  const zDiff = Math.abs(rz - z)

  if (xDiff > yDiff && xDiff > zDiff) {
    rx = -ry - rz
  } else if (yDiff > zDiff) {
    ry = -rx - rz
  } else {
    rz = -rx - ry
  }

  return { q: rx, r: rz }
}

export function pixelToHex(point: PixelPoint, options: HexPixelOptions): HexCoord {
  const origin = options.origin ?? { x: 0, y: 0 }
  const x = (point.x - origin.x) / options.size
  const y = (point.y - origin.y) / options.size
  return roundFractionalHex((2 / 3) * x, (-1 / 3) * x + (Math.sqrt(3) / 3) * y)
}

export function standardBoardPositions(radius = 3): HexCoord[] {
  return spiral({ q: 0, r: 0 }, radius)
}

export function isGeometricAdjacent(a: HexCoord, b: HexCoord): boolean {
  return distance(a, b) === 1
}

export function wormholesInTile(map: MapState, coord: HexCoord): WormholeTokenKind[] | undefined {
  const tile = map.tiles[tileKey(coord)]
  if (!tile || tile.knowledge === 'unknown') return undefined
  if (tile.knowledge === 'empty') return []
  return tile.tokens
    .map((token) => token.kind)
    .filter((kind): kind is WormholeTokenKind => wormholeTokenKinds.includes(kind as WormholeTokenKind))
}

export function hasMatchingWormhole(map: MapState, a: HexCoord, b: HexCoord): boolean | undefined {
  const aw = wormholesInTile(map, a)
  const bw = wormholesInTile(map, b)
  if (!aw || !bw) return undefined
  return aw.some((wormhole) => bw.includes(wormhole))
}

export function areAdjacent(map: MapState, a: HexCoord, b: HexCoord): boolean {
  if (isGeometricAdjacent(a, b)) return true
  return hasMatchingWormhole(map, a, b) === true
}

export function adjacencyState(map: MapState, a: HexCoord, b: HexCoord): AdjacencyState {
  if (isGeometricAdjacent(a, b)) return 'adjacent'
  const wormholeAdjacent = hasMatchingWormhole(map, a, b)
  if (wormholeAdjacent === true) return 'adjacent'
  if (wormholeAdjacent === undefined) return 'unknown'
  return 'notAdjacent'
}

export function adjacentSystems(map: MapState, coord: HexCoord): HexCoord[] {
  const geometric = neighbors(coord)
  const wormhole = Object.values(map.tiles)
    .filter((tile) => !isGeometricAdjacent(tile.position, coord) && hasMatchingWormhole(map, coord, tile.position) === true)
    .map((tile) => tile.position)
  const keyed = new Map<string, HexCoord>()
  for (const position of [...geometric, ...wormhole]) keyed.set(tileKey(position), position)
  return [...keyed.values()]
}
