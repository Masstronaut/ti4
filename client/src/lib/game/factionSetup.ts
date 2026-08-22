import type { Faction } from '../../server/catalog'
import type { SearchableCard } from '../../server/categories'

/**
 * Canonical faction setup, derived from `factions.csv` and resolved against the
 * technology catalog so the UI renders full technology cards instead of
 * duplicated names or stale copied rules text.
 *
 * Setup choices and unusual starting rules are represented structurally rather
 * than as lossy free text, so the reference layout can render them honestly.
 */

export type StartingTechnologyRule =
  | { kind: 'fixed'; names: string[] }
  | { kind: 'choose'; count: number; names: string[] }
  | { kind: 'none' }
  /** Rules that cannot be expressed as a list, e.g. Keleres or Deepwrought. */
  | { kind: 'special'; description: string }
  /** Ruleset provides no starting-technology data for this faction. */
  | { kind: 'unspecified' }

export interface StartingUnit {
  count: number
  unit: string
}

export interface HomePlanet {
  name: string
  resources?: number
  influence?: number
}

export interface FactionSetup {
  factionId: string
  factionName: string
  version: string
  commodities?: number
  homePlanets: HomePlanet[]
  startingFleet: StartingUnit[]
  startingTechnologyRule: StartingTechnologyRule
  /** Full technology records for guaranteed starting technologies. */
  startingTechnologies: SearchableCard[]
  /** Full technology records for the options of a `choose` rule. */
  startingTechnologyOptions: SearchableCard[]
  /** Names the rule referenced that the catalog could not resolve. */
  unresolvedTechnologyNames: string[]
}

export interface FactionUnitProfile {
  unit: string
  base: SearchableCard
  upgrade?: SearchableCard
  /** Saar's Floating Factory occupies the space area rather than a planet. */
  placement: 'space' | 'planet' | 'either'
  mobileStructure: boolean
}

export interface FactionReference {
  setup: FactionSetup
  abilities: SearchableCard[]
  factionTechnologies: SearchableCard[]
  unitUpgrades: SearchableCard[]
  units: FactionUnitProfile[]
  flagship?: SearchableCard
  mech?: SearchableCard
  agent?: SearchableCard
  commander?: SearchableCard
  hero?: SearchableCard
  otherLeaders: SearchableCard[]
  breakthroughs: SearchableCard[]
  promissoryNotes: SearchableCard[]
  legendaryPlanets: SearchableCard[]
  plots: SearchableCard[]
}

const UNIT_ORDER = [
  'flagship',
  'war sun',
  'dreadnought',
  'carrier',
  'cruiser',
  'destroyer',
  'fighter',
  'infantry',
  'mech',
  'space dock',
  'pds',
]

const UNIT_SINGULAR: Record<string, string> = {
  carriers: 'carrier',
  cruisers: 'cruiser',
  destroyers: 'destroyer',
  dreadnoughts: 'dreadnought',
  fighters: 'fighter',
  infantry: 'infantry',
  'space docks': 'space dock',
  'war suns': 'war sun',
  pds: 'pds',
  mechs: 'mech',
  flagships: 'flagship',
}

function normalized(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

function orderIndex(unit: string): number {
  const index = UNIT_ORDER.indexOf(normalized(unit))
  return index >= 0 ? index : UNIT_ORDER.length
}

export function parseStartingFleet(value: string | undefined): StartingUnit[] {
  if (!value?.trim()) return []
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const match = /^(\d+)\s+(.*)$/.exec(entry)
      const count = match ? Number.parseInt(match[1], 10) : 1
      const label = normalized(match ? match[2] : entry)
      return { count, unit: UNIT_SINGULAR[label] ?? label }
    })
    .sort((a, b) => orderIndex(a.unit) - orderIndex(b.unit))
}

export function parseHomeSystem(value: string | undefined): HomePlanet[] {
  if (!value?.trim()) return []
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const match = /^(.*?)\s+(\d+)\s*\/\s*(\d+)$/.exec(entry)
      if (!match) return { name: entry }
      return { name: match[1].trim(), resources: Number.parseInt(match[2], 10), influence: Number.parseInt(match[3], 10) }
    })
}

function splitNames(value: string): string[] {
  return value
    .split(/,| and /i)
    .map((name) => name.trim())
    .filter((name) => Boolean(name) && normalized(name) !== 'none')
}

export function parseStartingTechnologyRule(value: string | undefined): StartingTechnologyRule {
  const raw = (value ?? '').trim()
  if (!raw) return { kind: 'unspecified' }
  if (normalized(raw) === 'none') return { kind: 'none' }

  // "Choose 1 of: A, B, C" / "Choose 1: of A, B" / "Choose two non-faction technologies…"
  const choose = /^choose\s+(\d+|one|two|three)\b/i.exec(raw)
  if (choose) {
    const word = normalized(choose[1])
    const count = word === 'one' ? 1 : word === 'two' ? 2 : word === 'three' ? 3 : Number.parseInt(word, 10)
    const listMatch = /(?:of\s*:|:\s*of|of)\s*(.+)$/i.exec(raw)
    const names = listMatch ? splitNames(listMatch[1]) : []
    if (names.length === 0) return { kind: 'special', description: raw }
    return { kind: 'choose', count: Number.isFinite(count) ? count : 1, names }
  }

  // Rules with no enumerable option list, e.g. Deepwrought or Obsidian.
  if (/^(during setup|setup is done)/i.test(raw)) return { kind: 'special', description: raw }

  return { kind: 'fixed', names: splitNames(raw) }
}

function technologyIndex(cards: SearchableCard[]): Map<string, SearchableCard> {
  const index = new Map<string, SearchableCard>()
  for (const card of cards) {
    if (card.type !== 'technology') continue
    const key = normalized(card.name).replace(/[^a-z0-9]/g, '')
    // Prefer the general (non-faction) printing when names collide.
    if (!index.has(key) || (!card.factionId && index.get(key)?.type === 'technology')) index.set(key, card)
  }
  return index
}

function resolveTechnologies(
  names: string[],
  index: Map<string, SearchableCard>,
): { resolved: SearchableCard[]; unresolved: string[] } {
  const resolved: SearchableCard[] = []
  const unresolved: string[] = []
  for (const name of names) {
    const card = index.get(normalized(name).replace(/[^a-z0-9]/g, ''))
    if (card) resolved.push(card)
    else unresolved.push(name)
  }
  return { resolved, unresolved }
}

export function buildFactionSetup(faction: Faction, cards: SearchableCard[]): FactionSetup {
  const rule = parseStartingTechnologyRule(faction.startingTechnologies)
  const index = technologyIndex(cards)
  const fixed = rule.kind === 'fixed' ? resolveTechnologies(rule.names, index) : { resolved: [], unresolved: [] }
  const options = rule.kind === 'choose' ? resolveTechnologies(rule.names, index) : { resolved: [], unresolved: [] }

  return {
    factionId: faction.id,
    factionName: faction.name,
    version: faction.version,
    commodities: faction.commodities,
    homePlanets: parseHomeSystem(faction.homeSystem),
    startingFleet: parseStartingFleet(faction.startingFleet),
    startingTechnologyRule: rule,
    startingTechnologies: fixed.resolved,
    startingTechnologyOptions: options.resolved,
    unresolvedTechnologyNames: [...fixed.unresolved, ...options.unresolved],
  }
}

/**
 * A space dock is normally placed on a planet, but the Clan of Saar's Floating
 * Factory is placed in the space area and moves like a ship. Classification
 * reads only the unit card's own printed rules, never other printings or the
 * upgrade tier, so no faction is special-cased downstream.
 */
function placementOf(base: SearchableCard): FactionUnitProfile['placement'] {
  const text = (base.type === 'unit' ? base.textAbilities : '').toLowerCase()

  if (text.includes('placed in the space area') || text.includes('placed in a space area')) return 'space'
  const unit = normalized(base.type === 'unit' ? base.unit : '')
  if (unit === 'space dock' || unit === 'pds') return 'planet'
  if (unit === 'infantry' || unit === 'mech') return 'planet'
  return 'space'
}

function movesLikeShip(base: SearchableCard): boolean {
  const text = (base.type === 'unit' ? base.textAbilities : '').toLowerCase()
  return text.includes('move and retreat as if it were a ship')
}

function isStructure(unit: string): boolean {
  return normalized(unit) === 'space dock' || normalized(unit) === 'pds'
}

function unitProfiles(cards: SearchableCard[], factionId: string): FactionUnitProfile[] {
  const unitTypes = [...new Set(cards.filter((card) => card.type === 'unit').map((card) => normalized(card.unit)).filter(Boolean))]

  return unitTypes
    .map((unit): FactionUnitProfile | undefined => {
      const candidates = cards.filter((card) => card.type === 'unit' && normalized(card.unit) === unit)
      const base =
        candidates.find((card) => card.type === 'unit' && card.factionId === factionId) ??
        candidates.find((card) => card.type === 'unit' && !card.factionId)
      if (!base) return undefined

      const upgrades = cards.filter(
        (card) => card.type === 'technology' && normalized(card.techType) === 'unit upgrade' && normalized(card.unit) === unit,
      )
      const upgrade =
        upgrades.find((card) => card.type === 'technology' && card.factionId === factionId) ??
        upgrades.find((card) => card.type === 'technology' && !card.factionId)

      return {
        unit,
        base,
        upgrade,
        placement: placementOf(base),
        mobileStructure: isStructure(unit) && movesLikeShip(base),
      }
    })
    .filter((profile): profile is FactionUnitProfile => Boolean(profile))
    .sort((a, b) => orderIndex(a.unit) - orderIndex(b.unit) || a.unit.localeCompare(b.unit))
}

function belongsToFaction(card: SearchableCard, factionId: string): boolean {
  if ('factionId' in card && card.factionId === factionId) return true
  return card.type === 'plot' && card.factionIds.includes(factionId)
}

const VERSION_RANK: Record<string, number> = {
  'base game': 0,
  pok: 1,
  'codex 1': 2,
  'codex 2': 3,
  'codex 3': 4,
  'codex 4': 5,
  'thunders edge': 6,
  'twilights fall': 7,
}

/**
 * One card per name: when a component is reprinted (e.g. a base-game ability
 * errata'd in a later expansion), only the newest printing is listed.
 */
function latestPrintings(cards: SearchableCard[]): SearchableCard[] {
  const rank = (card: SearchableCard): number => VERSION_RANK[card.version.trim().toLowerCase()] ?? -1
  const latest = new Map<string, SearchableCard>()
  for (const card of cards) {
    const incumbent = latest.get(normalized(card.name))
    if (!incumbent || rank(card) >= rank(incumbent)) latest.set(normalized(card.name), card)
  }
  return [...latest.values()]
}

function leaderOfType(leaders: SearchableCard[], type: string): SearchableCard | undefined {
  return leaders.find((card) => card.type === 'faction_leader' && normalized(card.leaderType) === type)
}

export function buildFactionReference(faction: Faction, cards: SearchableCard[]): FactionReference {
  const own = cards.filter((card) => belongsToFaction(card, faction.id))
  const leaders = latestPrintings(own.filter((card) => card.type === 'faction_leader'))
  const factionUnits = own.filter((card) => card.type === 'unit')
  const byName = (a: SearchableCard, b: SearchableCard): number => a.name.localeCompare(b.name)

  return {
    setup: buildFactionSetup(faction, cards),
    abilities: latestPrintings(own.filter((card) => card.type === 'faction_ability')).sort(byName),
    factionTechnologies: latestPrintings(
      own.filter((card) => card.type === 'technology' && normalized(card.techType) !== 'unit upgrade'),
    ).sort(byName),
    unitUpgrades: latestPrintings(
      own.filter((card) => card.type === 'technology' && normalized(card.techType) === 'unit upgrade'),
    ).sort(byName),
    units: unitProfiles(cards, faction.id),
    flagship: factionUnits.find((card) => card.type === 'unit' && normalized(card.unit) === 'flagship'),
    mech: factionUnits.find((card) => card.type === 'unit' && normalized(card.unit) === 'mech'),
    agent: leaderOfType(leaders, 'agent'),
    commander: leaderOfType(leaders, 'commander'),
    hero: leaderOfType(leaders, 'hero'),
    otherLeaders: leaders.filter(
      (card) => card.type === 'faction_leader' && !['agent', 'commander', 'hero'].includes(normalized(card.leaderType)),
    ),
    breakthroughs: latestPrintings(own.filter((card) => card.type === 'breakthrough')).sort(byName),
    promissoryNotes: latestPrintings(own.filter((card) => card.type === 'promissory_note')).sort(byName),
    legendaryPlanets: latestPrintings(own.filter((card) => card.type === 'legendary_planet')).sort(byName),
    plots: latestPrintings(own.filter((card) => card.type === 'plot')).sort(byName),
  }
}

/**
 * Separates canonical setup facts from what a session has actually recorded, so
 * a player view never conflates "starts with" and "currently owns".
 */
export interface FactionSessionView {
  reference: FactionReference
  startingTechnologyIds: string[]
  recordedTechnologyIds: string[]
  acquiredTechnologyIds: string[]
  missingStartingTechnologyIds: string[]
  technologyKnowledge: 'complete' | 'partial'
}

export function buildFactionSessionView(
  reference: FactionReference,
  recordedTechnologyIds: string[],
  technologyKnowledge: 'complete' | 'partial',
): FactionSessionView {
  const startingTechnologyIds = reference.setup.startingTechnologies.map((card) => card.id)
  const recorded = new Set(recordedTechnologyIds)
  const starting = new Set(startingTechnologyIds)

  return {
    reference,
    startingTechnologyIds,
    recordedTechnologyIds,
    acquiredTechnologyIds: recordedTechnologyIds.filter((id) => !starting.has(id)),
    missingStartingTechnologyIds: technologyKnowledge === 'complete' ? startingTechnologyIds.filter((id) => !recorded.has(id)) : [],
    technologyKnowledge,
  }
}
