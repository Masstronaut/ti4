export type CombatMode = 'space' | 'ground'

export type UnitKey =
  | 'infantry'
  | 'fighter'
  | 'destroyer'
  | 'cruiser'
  | 'carrier'
  | 'dreadnought'
  | 'flagship'
  | 'war sun'
  | 'mech'
  | 'pds'
  | 'space dock'

export type CombatTiming =
  | 'combat-roll'
  | 'anti-fighter-barrage'
  | 'bombardment'
  | 'space-cannon'
  | 'assign-hits'
  | 'start-combat'
  | 'unsupported'

export interface RollProfile {
  value: number
  dice: number
}

export interface UnitProfile {
  id: string
  unitKey: UnitKey
  name: string
  factionId?: string
  upgraded?: boolean
  cost?: number
  combat?: RollProfile
  move?: number
  capacity?: number
  sustain?: boolean
  antiFighterBarrage?: RollProfile
  bombardment?: RollProfile
  spaceCannon?: RollProfile
  production?: number
  modes: CombatMode[]
  isShip: boolean
  isStructure: boolean
  isCombatant: boolean
  preservePriority: number
  notes?: string[]
}

export interface CombatEffect {
  id: string
  name: string
  timing: CombatTiming
  supported: boolean
  warning?: string
  appliesTo?: CombatMode[]
  combatModifier?: number
  groundCombatModifier?: number
  antiFighterBarrageModifier?: number
  sustainCancels?: number
}

const generalUnits: UnitProfile[] = [
  { id: 'infantry-i', unitKey: 'infantry', name: 'Infantry I', cost: 0.5, combat: { value: 8, dice: 1 }, modes: ['ground'], isShip: false, isStructure: false, isCombatant: true, preservePriority: 1 },
  { id: 'infantry-ii', unitKey: 'infantry', name: 'Infantry II', upgraded: true, cost: 0.5, combat: { value: 7, dice: 1 }, modes: ['ground'], isShip: false, isStructure: false, isCombatant: true, preservePriority: 1 },
  { id: 'fighter-i', unitKey: 'fighter', name: 'Fighter I', cost: 0.5, combat: { value: 9, dice: 1 }, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 1 },
  { id: 'fighter-ii', unitKey: 'fighter', name: 'Fighter II', upgraded: true, cost: 0.5, combat: { value: 8, dice: 1 }, move: 2, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 1 },
  { id: 'destroyer-i', unitKey: 'destroyer', name: 'Destroyer I', cost: 1, combat: { value: 9, dice: 1 }, move: 2, antiFighterBarrage: { value: 9, dice: 2 }, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 2 },
  { id: 'destroyer-ii', unitKey: 'destroyer', name: 'Destroyer II', upgraded: true, cost: 1, combat: { value: 8, dice: 1 }, move: 2, antiFighterBarrage: { value: 6, dice: 3 }, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 2 },
  { id: 'cruiser-i', unitKey: 'cruiser', name: 'Cruiser I', cost: 2, combat: { value: 7, dice: 1 }, move: 2, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 3 },
  { id: 'cruiser-ii', unitKey: 'cruiser', name: 'Cruiser II', upgraded: true, cost: 2, combat: { value: 6, dice: 1 }, move: 3, capacity: 1, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 3 },
  { id: 'carrier-i', unitKey: 'carrier', name: 'Carrier I', cost: 3, combat: { value: 9, dice: 1 }, move: 1, capacity: 4, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 4 },
  { id: 'carrier-ii', unitKey: 'carrier', name: 'Carrier II', upgraded: true, cost: 3, combat: { value: 9, dice: 1 }, move: 2, capacity: 6, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 4 },
  { id: 'dreadnought-i', unitKey: 'dreadnought', name: 'Dreadnought I', cost: 4, combat: { value: 5, dice: 1 }, move: 1, capacity: 1, sustain: true, bombardment: { value: 5, dice: 1 }, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 7 },
  { id: 'dreadnought-ii', unitKey: 'dreadnought', name: 'Dreadnought II', upgraded: true, cost: 4, combat: { value: 5, dice: 1 }, move: 2, capacity: 1, sustain: true, bombardment: { value: 5, dice: 1 }, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 7 },
  { id: 'war-sun', unitKey: 'war sun', name: 'War Sun', upgraded: true, cost: 12, combat: { value: 3, dice: 3 }, move: 2, capacity: 6, sustain: true, bombardment: { value: 3, dice: 3 }, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 10 },
  { id: 'pds-i', unitKey: 'pds', name: 'PDS I', spaceCannon: { value: 6, dice: 1 }, modes: [], isShip: false, isStructure: true, isCombatant: false, preservePriority: 0 },
  { id: 'pds-ii', unitKey: 'pds', name: 'PDS II', upgraded: true, spaceCannon: { value: 5, dice: 1 }, modes: [], isShip: false, isStructure: true, isCombatant: false, preservePriority: 0 },
  { id: 'space-dock-i', unitKey: 'space dock', name: 'Space Dock I', modes: [], isShip: false, isStructure: true, isCombatant: false, preservePriority: 0, notes: ['Planetary structure; not a combatant.'] },
  { id: 'space-dock-ii', unitKey: 'space dock', name: 'Space Dock II', upgraded: true, modes: [], isShip: false, isStructure: true, isCombatant: false, preservePriority: 0, notes: ['Planetary structure; not a combatant.'] },
]

const factionUnits: UnitProfile[] = [
  { id: 'saar-son-of-ragh', unitKey: 'flagship', name: 'Son of Ragh', factionId: 'saar', cost: 8, combat: { value: 5, dice: 2 }, move: 1, capacity: 3, sustain: true, antiFighterBarrage: { value: 6, dice: 4 }, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 9 },
  { id: 'saar-scavenger-zeta', unitKey: 'mech', name: 'Scavenger Zeta', factionId: 'saar', cost: 2, combat: { value: 6, dice: 1 }, sustain: true, modes: ['ground'], isShip: false, isStructure: false, isCombatant: true, preservePriority: 6, notes: ['DEPLOY is not automatic during isolated combat simulation.'] },
  { id: 'saar-floating-factory-i', unitKey: 'space dock', name: 'Floating Factory I', factionId: 'saar', move: 1, capacity: 4, production: 5, modes: ['space'], isShip: false, isStructure: true, isCombatant: false, preservePriority: 0, notes: ['Space-area structure. It rolls no combat dice and is destroyed if blockaded.'] },
  { id: 'saar-floating-factory-ii', unitKey: 'space dock', name: 'Floating Factory II', factionId: 'saar', upgraded: true, move: 2, capacity: 5, production: 7, modes: ['space'], isShip: false, isStructure: true, isCombatant: false, preservePriority: 0, notes: ['Space-area structure. It rolls no combat dice and is destroyed if blockaded.'] },
  { id: 'jolnar-jn-s-hylarim', unitKey: 'flagship', name: 'J.N.S. Hylarim', factionId: 'jolnar', cost: 8, combat: { value: 6, dice: 2 }, move: 1, capacity: 3, sustain: true, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 9, notes: ['Extra hits on natural 9-10 are not supported.'] },
  { id: 'jolnar-shield-paling', unitKey: 'mech', name: 'Shield Paling', factionId: 'jolnar', cost: 2, combat: { value: 6, dice: 1 }, sustain: true, modes: ['ground'], isShip: false, isStructure: false, isCombatant: true, preservePriority: 6, notes: ['Infantry on this planet ignore Fragile only when the caller opts into that context.'] },
  { id: 'sol-advanced-carrier-i', unitKey: 'carrier', name: 'Advanced Carrier I', factionId: 'sol', cost: 3, combat: { value: 9, dice: 1 }, move: 1, capacity: 6, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 4 },
  { id: 'sol-spec-ops-i', unitKey: 'infantry', name: 'Spec Ops I', factionId: 'sol', cost: 0.5, combat: { value: 7, dice: 1 }, modes: ['ground'], isShip: false, isStructure: false, isCombatant: true, preservePriority: 1 },
  { id: 'naalu-hybrid-crystal-fighter-i', unitKey: 'fighter', name: 'Hybrid Crystal Fighter I', factionId: 'naalu', cost: 0.5, combat: { value: 8, dice: 1 }, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 1 },
  { id: 'naalu-hybrid-crystal-fighter-ii', unitKey: 'fighter', name: 'Hybrid Crystal Fighter II', factionId: 'naalu', upgraded: true, cost: 0.5, combat: { value: 7, dice: 1 }, move: 2, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 1 },
  { id: 'lizix-super-dreadnought-i', unitKey: 'dreadnought', name: 'Super Dreadnought I', factionId: 'lizix', cost: 4, combat: { value: 5, dice: 1 }, move: 1, capacity: 2, sustain: true, bombardment: { value: 5, dice: 1 }, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 7 },
  { id: 'lizix-super-dreadnought-ii', unitKey: 'dreadnought', name: 'Super Dreadnought II', factionId: 'lizix', upgraded: true, cost: 4, combat: { value: 4, dice: 1 }, move: 2, capacity: 2, sustain: true, bombardment: { value: 4, dice: 1 }, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 7 },
  { id: 'muaat-prototype-war-sun-i', unitKey: 'war sun', name: 'Prototype War Sun I', factionId: 'muaat', cost: 12, combat: { value: 3, dice: 3 }, move: 1, capacity: 6, sustain: true, bombardment: { value: 3, dice: 3 }, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 10 },
  { id: 'muaat-prototype-war-sun-ii', unitKey: 'war sun', name: 'Prototype War Sun II', factionId: 'muaat', upgraded: true, cost: 10, combat: { value: 3, dice: 3 }, move: 3, capacity: 6, sustain: true, bombardment: { value: 3, dice: 3 }, modes: ['space'], isShip: true, isStructure: false, isCombatant: true, preservePriority: 10 },
]

const technologyEffects: CombatEffect[] = [
  { id: 'jolnar-fragile', name: 'Fragile', timing: 'combat-roll', supported: true, appliesTo: ['ground'], groundCombatModifier: -1 },
  { id: 'fragile', name: 'Fragile', timing: 'combat-roll', supported: true, appliesTo: ['ground'], groundCombatModifier: -1 },
  { id: 'morale-boost', name: 'Morale Boost', timing: 'combat-roll', supported: true, combatModifier: 1 },
  { id: 'supercharge', name: 'Supercharge', timing: 'combat-roll', supported: true, combatModifier: 1 },
  { id: 'non-euclidean-shielding', name: 'Non-Euclidean Shielding', timing: 'assign-hits', supported: true, sustainCancels: 2 },
  { id: 'duranium-armor', name: 'Duranium Armor', timing: 'assign-hits', supported: false, warning: 'Duranium Armor repair timing is context-dependent and is not modeled.' },
  { id: 'assault-cannon', name: 'Assault Cannon', timing: 'start-combat', supported: false, warning: 'Assault Cannon requires start-of-combat eligibility and target choice context; not modeled.' },
  { id: 'magen-defense-grid', name: 'Magen Defense Grid', timing: 'start-combat', supported: false, warning: 'Magen Defense Grid requires structure/planet context; configure explicit pre-combat hits instead.' },
  { id: 'plasma-scoring', name: 'Plasma Scoring', timing: 'bombardment', supported: false, warning: 'Plasma Scoring requires choosing one eligible unit; not modeled automatically.' },
  { id: 'graviton-laser-system', name: 'Graviton Laser System', timing: 'space-cannon', supported: false, warning: 'Graviton Laser System target restriction is not modeled.' },
]

export const unitProfiles: readonly UnitProfile[] = [...generalUnits, ...factionUnits]
export const combatEffects: readonly CombatEffect[] = technologyEffects

export function normalizeId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[Ωω]+/g, 'omega')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export function findCombatEffect(id: string): CombatEffect | undefined {
  const normalized = normalizeId(id)
  return combatEffects.find((effect) => effect.id === normalized || normalizeId(effect.name) === normalized)
}

export function hasUnitUpgrade(unitKey: UnitKey, technologyIds: readonly string[] = []): boolean {
  const normalized = technologyIds.map(normalizeId)
  if (unitKey === 'war sun') return normalized.includes('war-sun')
  return normalized.some((id) => id === `${unitKey.replaceAll(' ', '-')}-ii` || id.endsWith(`-${unitKey.replaceAll(' ', '-')}-ii`))
}

export function getUnitProfile(unitKey: string, options: { factionId?: string, upgraded?: boolean, technologyIds?: readonly string[] } = {}): UnitProfile | undefined {
  const normalizedUnit = normalizeId(unitKey).replaceAll('-', ' ')
  const upgraded = options.upgraded ?? hasUnitUpgrade(normalizedUnit as UnitKey, options.technologyIds)
  const factionId = options.factionId ? normalizeId(options.factionId) : undefined

  const factionMatch = unitProfiles.find((profile) => (
    profile.unitKey === normalizedUnit
    && profile.factionId === factionId
    && Boolean(profile.upgraded) === Boolean(upgraded)
  ))
  if (factionMatch) return factionMatch

  const baseFactionMatch = unitProfiles.find((profile) => (
    profile.unitKey === normalizedUnit
    && profile.factionId === factionId
    && !profile.upgraded
  ))
  if (baseFactionMatch && !upgraded) return baseFactionMatch

  return unitProfiles.find((profile) => (
    profile.unitKey === normalizedUnit
    && !profile.factionId
    && Boolean(profile.upgraded) === Boolean(upgraded)
  )) ?? unitProfiles.find((profile) => profile.unitKey === normalizedUnit && !profile.factionId && !profile.upgraded)
}

export function supportedUnitKeysForMode(mode: CombatMode): UnitKey[] {
  return Array.from(new Set(unitProfiles
    .filter((profile) => profile.modes.includes(mode) || (mode === 'space' && profile.unitKey === 'space dock'))
    .map((profile) => profile.unitKey)))
}
