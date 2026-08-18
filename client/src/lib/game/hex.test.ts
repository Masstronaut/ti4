import test from 'node:test'
import assert from 'node:assert/strict'
import type { HexTile, MapState } from '../session/types'
import { tileKey } from '../session/types'
import { adjacencyState, areAdjacent, distance, hexToPixel, neighbors, pixelToHex, ring, spiral, standardBoardPositions } from './hex'

function tile(q: number, r: number, tokens: HexTile['tokens'] = []): HexTile {
  return {
    position: { q, r },
    knowledge: 'known',
    planets: [],
    spaceUnits: [],
    tokens,
  }
}

test('true axial adjacency and distance work on a known board', () => {
  assert.equal(distance({ q: 0, r: 0 }, { q: 3, r: -2 }), 3)
  assert.deepEqual(neighbors({ q: 0, r: 0 }), [
    { q: 1, r: 0 },
    { q: 1, r: -1 },
    { q: 0, r: -1 },
    { q: -1, r: 0 },
    { q: -1, r: 1 },
    { q: 0, r: 1 },
  ])
})

test('ring and spiral generate expected unique positions', () => {
  assert.equal(ring({ q: 0, r: 0 }, 0).length, 1)
  assert.equal(ring({ q: 0, r: 0 }, 2).length, 12)
  assert.equal(spiral({ q: 0, r: 0 }, 3).length, 37)
  assert.equal(new Set(spiral({ q: 0, r: 0 }, 3).map(tileKey)).size, 37)
})

test('flat-top pixel projection round trips hex centers', () => {
  const options = { size: 42, origin: { x: 10, y: 20 } }
  for (const coord of spiral({ q: 0, r: 0 }, 3)) {
    assert.deepEqual(pixelToHex(hexToPixel(coord, options), options), coord)
  }
})

test('wormhole adjacency connects non-neighboring systems', () => {
  const map: MapState = { tiles: {} }
  const a = tile(0, 0, [{ kind: 'alpha-wormhole' }])
  const b = tile(3, -3, [{ kind: 'alpha-wormhole' }])
  const c = tile(-3, 3, [{ kind: 'beta-wormhole' }])
  map.tiles[tileKey(a.position)] = a
  map.tiles[tileKey(b.position)] = b
  map.tiles[tileKey(c.position)] = c

  assert.equal(distance(a.position, b.position), 3)
  assert.equal(areAdjacent(map, a.position, b.position), true)
  assert.equal(adjacencyState(map, a.position, c.position), 'notAdjacent')
})

test('standard TI board helper creates the 3-ring board with Mecatol at center', () => {
  const board = standardBoardPositions()
  assert.equal(board.length, 37)
  assert.deepEqual(board[0], { q: 0, r: 0 })
  assert.equal(board.every((coord) => distance({ q: 0, r: 0 }, coord) <= 3), true)
})
