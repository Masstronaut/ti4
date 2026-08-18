import type { AnomalyKind, PlanetTrait, TechnologyColor } from './tiles'

export type ObjectiveStage = 'stage 1 public' | 'stage 2 public'
export type ObjectiveRequirementKind =
  | 'sameTraitPlanets'
  | 'unitUpgradeTechnologies'
  | 'technologyColorSets'
  | 'spend'
  | 'nonHomePlanets'
  | 'technologySpecialtyPlanets'
  | 'shipsAdjacentToMecatol'
  | 'structures'
  | 'attachmentPlanets'
  | 'flagshipOrWarSun'
  | 'unitSystemsWithoutPlanets'
  | 'landmarkSystemsWithUnits'
  | 'edgeSystemsWithUnits'
  | 'morePlanetsThanNeighbors'
  | 'nonFighterShipsInSystem'
  | 'planetInAnotherHomeSystem'
  | 'flagshipOrWarSunAtLandmark'
  | 'planetsAdjacentToDifferentHomeSystems'

export interface SpendRequirement {
  resources?: number
  influence?: number
  tradeGoods?: number
  commandTokens?: number
}

export interface ObjectiveRequirement {
  kind: ObjectiveRequirementKind
  count?: number
  perColorCount?: number
  colorSetCount?: number
  trait?: PlanetTrait
  spend?: SpendRequirement
  onPlanets?: boolean
  outsideHome?: boolean
  otherPlayers?: boolean
  landmarks?: ('legendary' | 'mecatol' | 'anomaly')[]
}

export interface PublicObjectiveDefinition {
  id: string
  name: string
  condition: string
  points: 1 | 2
  stage: ObjectiveStage
  whenToScore: string
  version: string
  requirement: ObjectiveRequirement
}

export interface TechnologyDefinition {
  id: string
  name: string
  color?: TechnologyColor
  unitUpgrade: boolean
  unit?: string
  factionId?: string
}

export interface FactionScoringAbility {
  factionId: string
  ignoreHomePlanetControlForScoring: boolean
}

export interface PlanetHomeDefinition {
  factionId: string
  planetIds: string[]
}

export function normalizeObjectiveId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[Ωω]+/g, 'omega')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function objective(name: string, condition: string, points: 1 | 2, stage: ObjectiveStage, version: string, requirement: ObjectiveRequirement): PublicObjectiveDefinition {
  return {
    id: normalizeObjectiveId(name),
    name,
    condition,
    points,
    stage,
    whenToScore: 'status phase',
    version,
    requirement,
  }
}

export const publicObjectives = [
  objective('Corner the Market', 'Control 4 planets that each have the same planet trait .', 1, 'stage 1 public', 'base game', { kind: 'sameTraitPlanets', count: 4 }),
  objective('Develop Weaponry', 'Own 2 unit upgrade technologies.', 1, 'stage 1 public', 'base game', { kind: 'unitUpgradeTechnologies', count: 2 }),
  objective('Diversify Research', 'Own 2 technologies in each of 2 colors.', 1, 'stage 1 public', 'base game', { kind: 'technologyColorSets', perColorCount: 2, colorSetCount: 2 }),
  objective('Erect a Monument', 'Spend 8 resources .', 1, 'stage 1 public', 'base game', { kind: 'spend', spend: { resources: 8 } }),
  objective('Expand Borders', 'Control 6 planets in non-home systems.', 1, 'stage 1 public', 'base game', { kind: 'nonHomePlanets', count: 6 }),
  objective('Found Research Outposts', 'Control 3 planets that have technology specialties .', 1, 'stage 1 public', 'base game', { kind: 'technologySpecialtyPlanets', count: 3 }),
  objective("Intimidate Council", "Have 1 or more ships in 2 systems that are adjacent to Mecatol Rex's System.", 1, 'stage 1 public', 'base game', { kind: 'shipsAdjacentToMecatol', count: 2 }),
  objective('Lead from the Front', 'Spend a total of 3 tokens from your tactic and/or strategy pools .', 1, 'stage 1 public', 'base game', { kind: 'spend', spend: { commandTokens: 3 } }),
  objective('Negotiate Trade Routes', 'Spend 5 trade goods .', 1, 'stage 1 public', 'base game', { kind: 'spend', spend: { tradeGoods: 5 } }),
  objective('Sway the Council', 'Spend 8 influence .', 1, 'stage 1 public', 'base game', { kind: 'spend', spend: { influence: 8 } }),
  objective('Amass wealth', 'Spend 3 influence , 3 resources , and 3 trade goods .', 1, 'stage 1 public', 'pok', { kind: 'spend', spend: { influence: 3, resources: 3, tradeGoods: 3 } }),
  objective('Build Defenses', 'Have 4 or more structures .', 1, 'stage 1 public', 'pok', { kind: 'structures', count: 4 }),
  objective('Discover Lost Outposts', 'Control 2 planets that have attachments .', 1, 'stage 1 public', 'pok', { kind: 'attachmentPlanets', count: 2 }),
  objective('Engineer a Marvel', 'Have your flagship or a war sun on the game board.', 1, 'stage 1 public', 'pok', { kind: 'flagshipOrWarSun', count: 1 }),
  objective('Explore Deep Space', 'Have units in 3 systems that do not contain planets.', 1, 'stage 1 public', 'pok', { kind: 'unitSystemsWithoutPlanets', count: 3 }),
  objective('Improve Infrastructure', 'Have structures on 3 planets outside of your home system .', 1, 'stage 1 public', 'pok', { kind: 'structures', count: 3, onPlanets: true, outsideHome: true }),
  objective('Make History', 'Have units in 2 systems that contain legendary planets , Mecatol Rex , or anomalies .', 1, 'stage 1 public', 'pok', { kind: 'landmarkSystemsWithUnits', count: 2, landmarks: ['legendary', 'mecatol', 'anomaly'] }),
  objective('Populate the Outer Rim', 'Have units in 3 systems on the edge of the game board other than your home system .', 1, 'stage 1 public', 'pok', { kind: 'edgeSystemsWithUnits', count: 3, outsideHome: true }),
  objective('Push Boundaries', 'Control more planets than each of 2 of your neighbors .', 1, 'stage 1 public', 'pok', { kind: 'morePlanetsThanNeighbors', count: 2 }),
  objective('Raise a Fleet', 'Have 5 or more non-fighter ships in 1 system.', 1, 'stage 1 public', 'pok', { kind: 'nonFighterShipsInSystem', count: 5 }),
  objective('Centralize Galactic Trade', 'Spend 10 trade goods .', 2, 'stage 2 public', 'base game', { kind: 'spend', spend: { tradeGoods: 10 } }),
  objective('Conquer the Weak', "Control 1 planet that is in another player's home system .", 2, 'stage 2 public', 'base game', { kind: 'planetInAnotherHomeSystem', count: 1 }),
  objective('Form Galactic Brain Trust', 'Control 5 planets that have technology specialties .', 2, 'stage 2 public', 'base game', { kind: 'technologySpecialtyPlanets', count: 5 }),
  objective('Found a Golden Age', 'Spend 16 resources .', 2, 'stage 2 public', 'base game', { kind: 'spend', spend: { resources: 16 } }),
  objective('Galvanize the People', 'Spend a total of 6 tokens from your tactic and/or strategy pools .', 2, 'stage 2 public', 'base game', { kind: 'spend', spend: { commandTokens: 6 } }),
  objective('Manipulate Galactic Law', 'Spend 16 influence .', 2, 'stage 2 public', 'base game', { kind: 'spend', spend: { influence: 16 } }),
  objective('Master the Sciences', 'Own 2 technologies in each of 4 colors.', 2, 'stage 2 public', 'base game', { kind: 'technologyColorSets', perColorCount: 2, colorSetCount: 4 }),
  objective('Revolutionize Warfare', 'Own 3 unit upgrade technologies.', 2, 'stage 2 public', 'base game', { kind: 'unitUpgradeTechnologies', count: 3 }),
  objective('Subdue the Galaxy', 'Control 11 planets in non-home systems.', 2, 'stage 2 public', 'base game', { kind: 'nonHomePlanets', count: 11 }),
  objective('Unify the Colonies', 'Control 6 planets that each have the same planet trait .', 2, 'stage 2 public', 'base game', { kind: 'sameTraitPlanets', count: 6 }),
  objective('Achieve Supremacy', "Have your flagship or a war sun in another player's home system or the Mecatol Rex system.", 2, 'stage 2 public', 'pok', { kind: 'flagshipOrWarSunAtLandmark', count: 1 }),
  objective('Become a Legend', 'Have units in 4 systems that contain legendary planets , Mecatol Rex , or anomalies .', 2, 'stage 2 public', 'pok', { kind: 'landmarkSystemsWithUnits', count: 4, landmarks: ['legendary', 'mecatol', 'anomaly'] }),
  objective('Command an Armada', 'Have 8 or more non-fighter ships in 1 system.', 2, 'stage 2 public', 'pok', { kind: 'nonFighterShipsInSystem', count: 8 }),
  objective('Construct Massive Cities', 'Have 7 or more structures .', 2, 'stage 2 public', 'pok', { kind: 'structures', count: 7 }),
  objective('Control the Borderlands', 'Have units in 5 systems on the edge of the game board other than your home system .', 2, 'stage 2 public', 'pok', { kind: 'edgeSystemsWithUnits', count: 5, outsideHome: true }),
  objective('Hold Vast Reserves', 'Spend 6 influence , 6 resources , and 6 trade goods .', 2, 'stage 2 public', 'pok', { kind: 'spend', spend: { influence: 6, resources: 6, tradeGoods: 6 } }),
  objective('Patrol Vast Territories', 'Have units in 5 systems that do not contain planets.', 2, 'stage 2 public', 'pok', { kind: 'unitSystemsWithoutPlanets', count: 5 }),
  objective('Protect the Border', 'Have structures on 5 planets outside of your home system .', 2, 'stage 2 public', 'pok', { kind: 'structures', count: 5, onPlanets: true, outsideHome: true }),
  objective('Reclaim Ancient Monuments', 'Control 3 planets that have attachments .', 2, 'stage 2 public', 'pok', { kind: 'attachmentPlanets', count: 3 }),
  objective('Rule Distant Lands', 'Control 2 planets that are each in or adjacent to a different, other player\'s home system .', 2, 'stage 2 public', 'pok', { kind: 'planetsAdjacentToDifferentHomeSystems', count: 2 }),
] as const satisfies readonly PublicObjectiveDefinition[]

export const publicObjectiveById = new Map(publicObjectives.map((objective) => [objective.id, objective]))

export const factionScoringAbilities: readonly FactionScoringAbility[] = [
  { factionId: 'saar', ignoreHomePlanetControlForScoring: true },
]

export const homePlanetDefinitions: readonly PlanetHomeDefinition[] = [
  { factionId: 'arborec', planetIds: ['nestphar'] },
  { factionId: 'barony', planetIds: ['arc-prime', 'wren-terra'] },
  { factionId: 'saar', planetIds: ['lisis-ii', 'ragh'] },
  { factionId: 'muaat', planetIds: ['muaat'] },
  { factionId: 'hacan', planetIds: ['arretze', 'hercant', 'kamdorn'] },
  { factionId: 'sol', planetIds: ['jord'] },
  { factionId: 'ghosts', planetIds: ['creuss'] },
  { factionId: 'lizix', planetIds: ['0-0-0'] },
  { factionId: 'mentak', planetIds: ['moll-primus'] },
  { factionId: 'naalu', planetIds: ['maaluuk', 'druua'] },
  { factionId: 'nekro', planetIds: ['mordai-ii'] },
  { factionId: 'sardakk', planetIds: ['tren-lak', 'quinarra'] },
  { factionId: 'jolnar', planetIds: ['jol', 'nar'] },
  { factionId: 'winnu', planetIds: ['winnu'] },
  { factionId: 'xxcha', planetIds: ['archon-ren', 'archon-tau'] },
  { factionId: 'yin', planetIds: ['darien'] },
  { factionId: 'yssaril', planetIds: ['retillion', 'shalloq'] },
  { factionId: 'argent', planetIds: ['valk', 'avar', 'yiir'] },
  { factionId: 'empyrean', planetIds: ['the-dark'] },
  { factionId: 'mahact', planetIds: ['ixth'] },
  { factionId: 'nra', planetIds: ['naazir', 'rokha'] },
  { factionId: 'nomad', planetIds: ['arcturus'] },
  { factionId: 'titans', planetIds: ['elysium'] },
  { factionId: 'cabal', planetIds: ['acheron'] },
]

const generalTechnology: readonly TechnologyDefinition[] = [
  { id: 'antimass-deflectors', name: 'Antimass Deflectors', color: 'blue', unitUpgrade: false },
  { id: 'dark-energy-tap', name: 'Dark Energy Tap', color: 'blue', unitUpgrade: false },
  { id: 'fleet-logistics', name: 'Fleet Logistics', color: 'blue', unitUpgrade: false },
  { id: 'gravity-drive', name: 'Gravity Drive', color: 'blue', unitUpgrade: false },
  { id: 'light-wave-deflector', name: 'Light/Wave Deflector', color: 'blue', unitUpgrade: false },
  { id: 'sling-relay', name: 'Sling Relay', color: 'blue', unitUpgrade: false },
  { id: 'bio-stims', name: 'Bio-Stims', color: 'green', unitUpgrade: false },
  { id: 'dacxive-animators', name: 'Dacxive Animators', color: 'green', unitUpgrade: false },
  { id: 'hyper-metabolism', name: 'Hyper Metabolism', color: 'green', unitUpgrade: false },
  { id: 'neural-motivator', name: 'Neural Motivator', color: 'green', unitUpgrade: false },
  { id: 'psychoarchaeology', name: 'Psychoarchaeology', color: 'green', unitUpgrade: false },
  { id: 'x-89-bacterial-weapon', name: 'X-89 Bacterial Weapon', color: 'green', unitUpgrade: false },
  { id: 'ai-development-algorithm', name: 'AI Development Algorithm', color: 'red', unitUpgrade: false },
  { id: 'assault-cannon', name: 'Assault Cannon', color: 'red', unitUpgrade: false },
  { id: 'duranium-armor', name: 'Duranium Armor', color: 'red', unitUpgrade: false },
  { id: 'magen-defense-grid', name: 'Magen Defense Grid', color: 'red', unitUpgrade: false },
  { id: 'plasma-scoring', name: 'Plasma Scoring', color: 'red', unitUpgrade: false },
  { id: 'self-assembly-routines', name: 'Self-Assembly Routines', color: 'red', unitUpgrade: false },
  { id: 'graviton-laser-system', name: 'Graviton Laser System', color: 'yellow', unitUpgrade: false },
  { id: 'integrated-economy', name: 'Integrated Economy', color: 'yellow', unitUpgrade: false },
  { id: 'predictive-intelligence', name: 'Predictive Intelligence', color: 'yellow', unitUpgrade: false },
  { id: 'sarween-tools', name: 'Sarween Tools', color: 'yellow', unitUpgrade: false },
  { id: 'scanlink-drone-network', name: 'Scanlink Drone Network', color: 'yellow', unitUpgrade: false },
  { id: 'transit-diodes', name: 'Transit Diodes', color: 'yellow', unitUpgrade: false },
  { id: 'carrier-ii', name: 'Carrier II', unitUpgrade: true, unit: 'carrier' },
  { id: 'cruiser-ii', name: 'Cruiser II', unitUpgrade: true, unit: 'cruiser' },
  { id: 'destroyer-ii', name: 'Destroyer II', unitUpgrade: true, unit: 'destroyer' },
  { id: 'dreadnought-ii', name: 'Dreadnought II', unitUpgrade: true, unit: 'dreadnought' },
  { id: 'fighter-ii', name: 'Fighter II', unitUpgrade: true, unit: 'fighter' },
  { id: 'infantry-ii', name: 'Infantry II', unitUpgrade: true, unit: 'infantry' },
  { id: 'pds-ii', name: 'PDS II', unitUpgrade: true, unit: 'pds' },
  { id: 'space-dock-ii', name: 'Space Dock II', unitUpgrade: true, unit: 'space dock' },
  { id: 'war-sun', name: 'War Sun', unitUpgrade: true, unit: 'war sun' },
]

export const technologyDefinitions: readonly TechnologyDefinition[] = [
  ...generalTechnology,
  { id: 'floating-factory-ii', name: 'Floating Factory II', factionId: 'saar', unitUpgrade: true, unit: 'space dock' },
  { id: 'prototype-war-sun-ii', name: 'Prototype War Sun II', factionId: 'muaat', unitUpgrade: true, unit: 'war sun' },
  { id: 'advanced-carrier-ii', name: 'Advanced Carrier II', factionId: 'sol', unitUpgrade: true, unit: 'carrier' },
  { id: 'super-dreadnought-ii', name: 'Super Dreadnought II', factionId: 'lizix', unitUpgrade: true, unit: 'dreadnought' },
  { id: 'hybrid-crystal-fighter-ii', name: 'Hybrid Crystal Fighter II', factionId: 'naalu', unitUpgrade: true, unit: 'fighter' },
  { id: 'letani-warrior-ii', name: 'Letani Warrior II', factionId: 'arborec', unitUpgrade: true, unit: 'infantry' },
  { id: 'strike-wing-alpha-ii', name: 'Strike Wing Alpha II', factionId: 'argent', unitUpgrade: true, unit: 'destroyer' },
  { id: 'saturn-engine-ii', name: 'Saturn Engine II', factionId: 'titans', unitUpgrade: true, unit: 'cruiser' },
  { id: 'hel-titan-ii', name: 'Hel-Titan II', factionId: 'titans', unitUpgrade: true, unit: 'pds' },
]

export const anomalyTileDefinitions: readonly { tileId: string, anomaly: AnomalyKind }[] = [
  { tileId: 'asteroid-field', anomaly: 'asteroid' },
  { tileId: 'gravity-rift', anomaly: 'gravity-rift' },
  { tileId: 'nebula', anomaly: 'nebula' },
  { tileId: 'supernova', anomaly: 'supernova' },
]
