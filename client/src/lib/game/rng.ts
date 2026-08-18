export interface Rng {
  next(): number
  rollDie(sides?: number): number
}

function seedToUint32(seed: string | number): number {
  if (typeof seed === 'number') {
    return seed >>> 0
  }

  let hash = 2166136261
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function createRng(seed: string | number = Date.now()): Rng {
  let state = seedToUint32(seed)

  return {
    next(): number {
      state += 0x6d2b79f5
      let value = state
      value = Math.imul(value ^ (value >>> 15), value | 1)
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296
    },
    rollDie(sides = 10): number {
      return Math.floor(this.next() * sides) + 1
    },
  }
}
