import Papa from 'papaparse'
import type {
  ActionCard,
  Agenda,
  Breakthrough,
  CardItem,
  Exploration,
  FactionAbility,
  FactionLeader,
  GalacticEvent,
  LegendaryPlanet,
  Plot,
  PromissoryNote,
  PublicObjective,
  SecretObjective,
  StrategyCard,
  Technology,
  Unit,
} from '../types'
import type { SearchableCard } from './categories'

export interface Faction {
  id: string
  name: string
  version: string
  startingFleet?: string
  startingTechnologies?: string
  homeSystem?: string
  commodities?: number
  priority?: number
}

export interface Catalog {
  cards: SearchableCard[]
  factions: Faction[]
  factionNames: Map<string, string>
}

const CATEGORY_SEARCH_TERMS: Record<CardItem['type'] | 'relic', string> = {
  action: 'action card',
  agenda: 'agenda',
  strategy: 'strategy card',
  public_objective: 'public objective',
  secret_objective: 'secret objective',
  legendary_planet: 'legendary planet',
  exploration: 'exploration',
  relic: 'relic',
  faction_ability: 'faction ability',
  faction_leader: 'faction leader',
  promissory_note: 'promissory note',
  breakthrough: 'breakthrough',
  technology: 'technology',
  galactic_event: 'galactic event',
  plot: 'plot',
  unit: 'unit',
}

const CSV_FILES = {
  action: 'action_cards.csv',
  strategy: 'strategy_cards.csv',
  agenda: 'agendas.csv',
  objectives: 'objectives.csv',
  legendaryPlanets: 'legendary_planets.csv',
  exploration: 'exploration.csv',
  factionAbilities: 'faction_abilities.csv',
  factionLeaders: 'faction_leaders.csv',
  promissoryNotes: 'promissory_notes.csv',
  breakthroughs: 'breakthroughs.csv',
  technologies: 'technologies.csv',
  factions: 'factions.csv',
  galacticEvents: 'galactic_events.csv',
  plots: 'plots.csv',
  units: 'units.csv',
}

let catalogPromise: Promise<Catalog> | undefined

export type CatalogCsvTexts = { [K in keyof typeof CSV_FILES]: string }

function parseCsvText<T>(text: string, file: string, mapRow: (row: Record<string, string>) => T): T[] {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
  })
  if (parsed.errors.length > 0) {
    throw new Error(`CSV parse error in ${file}: ${parsed.errors.map((error) => error.message).join('; ')}`)
  }
  return parsed.data.map(mapRow)
}

function optional(value: string | undefined): string | undefined {
  const trimmed = (value ?? '').trim()
  return trimmed || undefined
}

function bool(value: string | undefined): boolean {
  return (value ?? '').trim().toLowerCase() === 'true'
}

function parseFactionIds(value: string): string[] {
  const inner = value.replace(/^\[|\]$/g, '').trim()
  if (!inner) return []
  return inner.split(',').map((id) => id.trim()).filter(Boolean)
}

function slug(value: string): string {
  return value
    .replace(/[Ωω]/g, 'omega')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function cardId(card: CardItem): string {
  const factionId = 'factionId' in card ? card.factionId : ''
  const version = 'version' in card ? card.version : ''
  return [card.type, slug(card.name), slug(factionId || 'general'), slug(version || 'base')].join(':')
}

function withIds(cards: CardItem[]): SearchableCard[] {
  const seen = new Map<string, number>()
  return cards.map((card) => {
    const baseId = cardId(card)
    const next = seen.get(baseId) ?? 0
    seen.set(baseId, next + 1)
    return { ...card, id: next === 0 ? baseId : `${baseId}:${next + 1}` }
  })
}

function loadActionCards(text: string): ActionCard[] {
  return parseCsvText(text, CSV_FILES.action, (row) => ({
    name: row.name ?? '',
    quantity: row.quantity ?? '',
    timing: row.timing ?? '',
    effect: row.effect ?? '',
    version: row.version ?? '',
    excludeAfter: optional(row['exclude after']),
  }))
}

function loadStrategyCards(text: string): StrategyCard[] {
  return parseCsvText(text, CSV_FILES.strategy, (row) => ({
    name: row.name ?? '',
    initiative: row.initative ?? row.initiative ?? '',
    primary: row.primary ?? '',
    secondary: row.secondary ?? '',
    color: row.color ?? '',
    version: row.version ?? '',
    excludeAfter: optional(row['exclude after']),
  }))
}

function loadAgendas(text: string): Agenda[] {
  return parseCsvText(text, CSV_FILES.agenda, (row) => ({
    name: row.name ?? '',
    agendaType: row.type ?? '',
    elect: row.elect ?? '',
    effect: row.effect ?? '',
    version: row.version ?? '',
    removedInPok: row['removed in pok'] ?? '',
    excludeAfter: optional(row['exclude after']),
    excludeIn: optional(row['exclude in']),
  }))
}

function loadObjectives(text: string): { public: PublicObjective[]; secret: SecretObjective[] } {
  const rows = parseCsvText(text, CSV_FILES.objectives, (row) => ({
    name: row.name ?? '',
    condition: row.condition ?? '',
    points: row.points ?? '',
    type: (row.type ?? '').toLowerCase(),
    whenToScore: row['when to score'] ?? '',
    version: row.version ?? '',
    excludeAfter: optional(row['exclude after']),
    excludeInTwilightsFall: bool(row['exclude in twilights fall']),
  }))
  return {
    public: rows
      .filter((row) => row.type === 'stage 1 public' || row.type === 'stage 2 public')
      .map((row) => ({
        name: row.name,
        condition: row.condition,
        points: row.points,
        stage: row.type === 'stage 1 public' ? '1' : '2',
        whenToScore: row.whenToScore,
        version: row.version,
        excludeInTwilightsFall: row.excludeInTwilightsFall,
      })),
    secret: rows
      .filter((row) => row.type === 'secret')
      .map((row) => ({
        name: row.name,
        condition: row.condition,
        points: row.points,
        whenToScore: row.whenToScore,
        version: row.version,
        excludeAfter: row.excludeAfter,
        excludeInTwilightsFall: row.excludeInTwilightsFall,
      })),
  }
}

function loadLegendaryPlanets(text: string): LegendaryPlanet[] {
  return parseCsvText(text, CSV_FILES.legendaryPlanets, (row) => ({
    name: row.name ?? '',
    factionId: optional(row['faction id']),
    trait: row.trait ?? '',
    technology: row.technology ?? '',
    resources: row.resources ?? '',
    influence: row.influence ?? '',
    ability: row.ability ?? '',
    howToAcquire: row['how to acquire'] ?? '',
    version: row.version ?? '',
    excludeAfter: optional(row['exclude after']),
    excludeInTwilightsFall: bool(row['exclude in twilights fall']),
  }))
}

function loadExploration(text: string): Exploration[] {
  return parseCsvText(text, CSV_FILES.exploration, (row) => ({
    name: row.name ?? '',
    explorationType: row.type ?? '',
    quantity: row.quantity ?? '',
    effect: row.effect ?? '',
    version: row.version ?? '',
    excludeInTwilightsFall: bool(row['exclude in twilights fall']),
  }))
}

function loadFactions(text: string): Faction[] {
  return parseCsvText(text, CSV_FILES.factions, (row) => {
    const commodities = Number.parseInt((row.commodities ?? '').trim(), 10)
    const priority = Number.parseInt((row.priority ?? '').trim(), 10)
    return {
      id: (row.id ?? '').trim(),
      name: (row.name ?? '').trim(),
      version: (row.version ?? '').trim(),
      startingFleet: optional(row['starting fleet']),
      startingTechnologies: optional(row['starting technologies']),
      homeSystem: optional(row['home system']),
      commodities: Number.isNaN(commodities) ? undefined : commodities,
      priority: Number.isNaN(priority) ? undefined : priority,
    }
  }).filter((row) => row.id)
}

function loadFactionAbilities(text: string): FactionAbility[] {
  return parseCsvText(text, CSV_FILES.factionAbilities, (row) => ({
    factionId: (row['faction id'] ?? '').trim(),
    name: row.name ?? '',
    text: row.text ?? '',
    techType: optional(row.techType),
    version: row.version ?? '',
    excludeAfter: optional(row['exclude after']),
    requiresPok: bool(row['requires pok']),
  }))
}

function loadFactionLeaders(text: string): FactionLeader[] {
  return parseCsvText(text, CSV_FILES.factionLeaders, (row) => ({
    factionId: (row['faction id'] ?? '').trim(),
    tribuniId: optional(row['tribuni id']),
    leaderType: row.type ?? '',
    name: row.name ?? '',
    unlockCondition: row['unlock condition'] ?? '',
    abilityName: row['ability name'] ?? '',
    ability: row.ability ?? '',
    version: row.version ?? '',
    excludeAfter: optional(row['exclude after']),
    requiresPok: bool(row['requires pok']),
  }))
}

function loadPromissoryNotes(text: string): PromissoryNote[] {
  return parseCsvText(text, CSV_FILES.promissoryNotes, (row) => ({
    name: row.name ?? '',
    factionId: (row['faction id'] ?? '').trim(),
    effect: row.effect ?? '',
    version: row.version ?? '',
    excludeAfter: optional(row['exclude after']),
  }))
}

function loadBreakthroughs(text: string): Breakthrough[] {
  return parseCsvText(text, CSV_FILES.breakthroughs, (row) => ({
    factionId: (row['faction id'] ?? '').trim(),
    name: row.name ?? '',
    synergy: row.synergy ?? '',
    effect: row.effect ?? '',
    version: row.version ?? '',
  }))
}

function loadTechnologies(text: string): Technology[] {
  return parseCsvText(text, CSV_FILES.technologies, (row) => ({
    name: row.name ?? '',
    factionId: (row['faction id'] ?? '').trim(),
    techType: (row.type ?? '').trim(),
    unit: (row.unit ?? '').trim(),
    prerequisites: (row.prerequisites ?? '').trim(),
    effect: row.effect ?? '',
    version: row.version ?? '',
    excludeAfter: optional(row['exclude after']),
    requiresPok: bool(row['requires pok']),
  }))
}

function loadGalacticEvents(text: string): GalacticEvent[] {
  return parseCsvText(text, CSV_FILES.galacticEvents, (row) => ({
    name: row.name ?? '',
    effect: row.effect ?? '',
    version: row.version ?? '',
    requiresPok: bool(row['requires pok']),
  }))
}

function loadPlots(text: string): Plot[] {
  return parseCsvText(text, CSV_FILES.plots, (row) => ({
    name: row.name ?? '',
    factionIds: parseFactionIds(row['faction ids'] ?? ''),
    effect: row.effect ?? '',
    version: row.version ?? '',
  }))
}

function loadUnits(text: string): Unit[] {
  return parseCsvText(text, CSV_FILES.units, (row) => ({
    name: row.name ?? '',
    factionId: (row['faction id'] ?? '').trim(),
    unit: row.unit ?? '',
    cost: row.cost ?? '',
    move: row.move ?? '',
    combat: row.combat ?? '',
    capacity: row.capacity ?? '',
    textAbilities: row['text abilities'] ?? '',
    unitAbilities: row['unit abilities'] ?? '',
    version: row.version ?? '',
    excludeAfter: optional(row['exclude after']),
    requiresPok: bool(row['requires pok']),
  }))
}

function factionName(factionNames: Map<string, string>, factionId: string | undefined): string | undefined {
  return factionId ? factionNames.get(factionId) : undefined
}

function createSearchText(values: Array<string | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export function buildCatalogFromCsvTexts(texts: CatalogCsvTexts): Catalog {
  const [
    actionCards,
    strategyCards,
    agendas,
    objectives,
    legendaryPlanets,
    exploration,
    factionAbilities,
    factionLeaders,
    promissoryNotes,
    breakthroughs,
    technologies,
    galacticEvents,
    plots,
    units,
    factions,
  ] = [
    loadActionCards(texts.action),
    loadStrategyCards(texts.strategy),
    loadAgendas(texts.agenda),
    loadObjectives(texts.objectives),
    loadLegendaryPlanets(texts.legendaryPlanets),
    loadExploration(texts.exploration),
    loadFactionAbilities(texts.factionAbilities),
    loadFactionLeaders(texts.factionLeaders),
    loadPromissoryNotes(texts.promissoryNotes),
    loadBreakthroughs(texts.breakthroughs),
    loadTechnologies(texts.technologies),
    loadGalacticEvents(texts.galacticEvents),
    loadPlots(texts.plots),
    loadUnits(texts.units),
    loadFactions(texts.factions),
  ]
  const factionNames = new Map(factions.map((faction) => [faction.id, faction.name]))

  const cards: CardItem[] = [
    ...actionCards.map((card): CardItem => ({
      type: 'action',
      ...card,
      searchText: createSearchText([CATEGORY_SEARCH_TERMS.action, card.name, card.quantity, card.timing, card.effect, card.version]),
    })),
    ...strategyCards.map((card): CardItem => ({
      type: 'strategy',
      ...card,
      searchText: createSearchText([CATEGORY_SEARCH_TERMS.strategy, card.name, card.initiative, card.primary, card.secondary, card.color, card.version]),
    })),
    ...agendas.map((card): CardItem => ({
      ...card,
      type: 'agenda',
      searchText: createSearchText([
        CATEGORY_SEARCH_TERMS.agenda,
        card.name,
        card.agendaType,
        card.elect,
        card.effect,
        card.version,
        card.removedInPok === 'true' ? 'removed prophecy kings pok' : undefined,
      ]),
    })),
    ...objectives.public.map((card): CardItem => ({
      ...card,
      type: 'public_objective',
      searchText: createSearchText([CATEGORY_SEARCH_TERMS.public_objective, card.name, card.condition, card.points, card.stage, card.whenToScore, card.version]),
    })),
    ...objectives.secret.map((card): CardItem => ({
      ...card,
      type: 'secret_objective',
      searchText: createSearchText([CATEGORY_SEARCH_TERMS.secret_objective, card.name, card.condition, card.points, card.whenToScore, card.version]),
    })),
    ...legendaryPlanets.map((card): CardItem => ({
      ...card,
      factionName: factionName(factionNames, card.factionId),
      type: 'legendary_planet',
      searchText: createSearchText([
        CATEGORY_SEARCH_TERMS.legendary_planet,
        card.name,
        card.factionId,
        factionName(factionNames, card.factionId),
        card.trait,
        card.technology,
        card.resources,
        card.influence,
        card.ability,
        card.howToAcquire,
        card.version,
      ]),
    })),
    ...exploration.map((card): CardItem => {
      const isRelic = (card.explorationType ?? '').toLowerCase() === 'relic'
      return {
        ...card,
        type: 'exploration',
        searchText: createSearchText([
          isRelic ? CATEGORY_SEARCH_TERMS.relic : undefined,
          CATEGORY_SEARCH_TERMS.exploration,
          card.name,
          card.explorationType,
          card.quantity,
          card.effect,
          card.version,
        ]),
      }
    }),
    ...factionAbilities.map((card): CardItem => ({
      ...card,
      factionName: factionName(factionNames, card.factionId),
      type: 'faction_ability',
      searchText: createSearchText([CATEGORY_SEARCH_TERMS.faction_ability, card.factionId, factionName(factionNames, card.factionId), card.name, card.text, card.version]),
    })),
    ...factionLeaders.map((card): CardItem => ({
      ...card,
      factionName: factionName(factionNames, card.factionId),
      tribuniName: factionName(factionNames, card.tribuniId),
      type: 'faction_leader',
      searchText: createSearchText([
        CATEGORY_SEARCH_TERMS.faction_leader,
        card.factionId,
        factionName(factionNames, card.factionId),
        card.tribuniId,
        factionName(factionNames, card.tribuniId),
        card.leaderType,
        card.name,
        card.unlockCondition,
        card.abilityName,
        card.ability,
        card.version,
      ]),
    })),
    ...promissoryNotes.map((card): CardItem => ({
      ...card,
      factionName: factionName(factionNames, card.factionId),
      type: 'promissory_note',
      searchText: createSearchText([CATEGORY_SEARCH_TERMS.promissory_note, card.name, card.factionId, factionName(factionNames, card.factionId), card.effect, card.version]),
    })),
    ...breakthroughs.map((card): CardItem => ({
      ...card,
      factionName: factionName(factionNames, card.factionId),
      type: 'breakthrough',
      searchText: createSearchText([CATEGORY_SEARCH_TERMS.breakthrough, card.factionId, factionName(factionNames, card.factionId), card.name, card.synergy, card.effect, card.version]),
    })),
    ...technologies.map((card): CardItem => ({
      ...card,
      factionName: factionName(factionNames, card.factionId),
      type: 'technology',
      searchText: createSearchText([CATEGORY_SEARCH_TERMS.technology, card.name, card.factionId, factionName(factionNames, card.factionId), card.techType, card.unit, card.prerequisites, card.effect, card.version]),
    })),
    ...galacticEvents.map((card): CardItem => ({
      ...card,
      type: 'galactic_event',
      searchText: createSearchText([CATEGORY_SEARCH_TERMS.galactic_event, card.name, card.effect, card.version]),
    })),
    ...plots.map((card): CardItem => ({
      ...card,
      type: 'plot',
      searchText: createSearchText([CATEGORY_SEARCH_TERMS.plot, card.name, card.factionIds.join(' '), card.effect, card.version]),
    })),
    ...units.map((card): CardItem => ({
      ...card,
      factionName: factionName(factionNames, card.factionId),
      type: 'unit',
      searchText: createSearchText([
        CATEGORY_SEARCH_TERMS.unit,
        card.name,
        card.factionId,
        factionName(factionNames, card.factionId),
        card.unit,
        card.cost,
        card.move,
        card.combat,
        card.capacity,
        card.textAbilities,
        card.unitAbilities,
        card.version,
      ]),
    })),
  ]

  return { cards: withIds(cards), factions, factionNames }
}

async function readCatalogCsvTexts(): Promise<CatalogCsvTexts> {
  const { readFile } = await import('node:fs/promises')
  const { dirname, join } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const dataDir = process.env.TI4LOOKUP_DATA_DIR ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public')
  const entries = await Promise.all(
    Object.entries(CSV_FILES).map(async ([key, file]) => [key, await readFile(join(dataDir, file), 'utf8')] as const),
  )
  return Object.fromEntries(entries) as CatalogCsvTexts
}

async function loadCatalogInner(): Promise<Catalog> {
  return buildCatalogFromCsvTexts(await readCatalogCsvTexts())
}

export function loadCatalog(): Promise<Catalog> {
  catalogPromise ??= loadCatalogInner()
  return catalogPromise
}

export function resetCatalogCache(): void {
  catalogPromise = undefined
}
