import type { CategoryId, SearchableCard } from '../server/categories'
import type { ExpansionId } from './expansions'

export interface FacetDefinition {
  key: string
  label: string
  getValues: (card: SearchableCard) => string[]
}

export interface ComponentTypeDefinition {
  slug: string
  aliases: string[]
  category: CategoryId
  label: string
  shortLabel: string
  description: string
  facets: FacetDefinition[]
}

export interface ComponentTypeView {
  slug: string
  category: CategoryId
  label: string
  shortLabel: string
  description: string
}

export interface SummaryToken {
  label: string
  iconSrc?: string
  kind?: 'label' | 'loop'
}

const FACTION_ICON_IDS = new Set([
  'arborec',
  'argent',
  'aur',
  'avarice',
  'barony',
  'bastion',
  'cabal',
  'crimson',
  'deepwrought',
  'empyrean',
  'firmament',
  'ghosts',
  'hacan',
  'janovet',
  'jolnar',
  'keleres',
  'lakoe',
  'lizards',
  'lizix',
  'lurch',
  'mahact',
  'mentak',
  'muaat',
  'naalu',
  'nekro',
  'nomad',
  'nra',
  'obsidian',
  'ruby',
  'saar',
  'saint',
  'sardakk',
  'sol',
  'titans',
  'viroset',
  'winnu',
  'xxcha',
  'yin',
  'yssaril',
])
const TECH_ICON_TYPES = new Set(['blue', 'green', 'red', 'yellow'])
const PLANET_TRAIT_ICONS = new Set(['cultural', 'hazardous', 'industrial', 'legendary'])
const EXPLORATION_TYPE_ICONS = new Set(['cultural', 'frontier', 'hazardous', 'industrial', 'relic'])

export function componentTypeView(type: ComponentTypeDefinition): ComponentTypeView {
  return {
    slug: type.slug,
    category: type.category,
    label: type.label,
    shortLabel: type.shortLabel,
    description: type.description,
  }
}

function text(value: unknown): string[] {
  return typeof value === 'string' && value.trim() ? [value.trim()] : []
}

function faction(card: SearchableCard): string[] {
  if ('factionName' in card && card.factionName) return [card.factionName]
  if ('factionId' in card && card.factionId) return [card.factionId]
  return ['General']
}

function imageToken(label: string, iconName: string): SummaryToken {
  return { label, iconSrc: `/images/${iconName}.png` }
}

function factionToken(factionId: string | undefined, fallbackLabel?: string): SummaryToken[] {
  const id = factionId?.trim()
  if (!id) return []
  const label = fallbackLabel?.trim() || id
  return [FACTION_ICON_IDS.has(id) ? imageToken(label, id) : { label }]
}

function techTypeToken(value: string | undefined): SummaryToken[] {
  const label = value?.trim()
  if (!label) return []
  const iconName = label.toLowerCase()
  return [TECH_ICON_TYPES.has(iconName) ? imageToken(label, iconName) : { label }]
}

function iconIfAvailable(value: string | undefined, iconNames: Set<string>): SummaryToken[] {
  const label = value?.trim()
  if (!label) return []
  const iconName = label.toLowerCase()
  return [iconNames.has(iconName) ? imageToken(label, iconName) : { label }]
}

function prerequisiteTokens(value: string): SummaryToken[] {
  const prerequisites = value
    .replace(/[\[\]]/g, '')
    .split(',')
    .map((prerequisite) => prerequisite.trim())
    .filter(Boolean)

  return prerequisites.flatMap((prerequisite) => techTypeToken(prerequisite))
}

function labeledPrerequisiteTokens(value: string): SummaryToken[] {
  const prerequisites = prerequisiteTokens(value)
  return prerequisites.length ? [{ label: 'Prereqs', kind: 'label' }, ...prerequisites] : []
}

function synergyTokens(value: string): SummaryToken[] {
  const colors = prerequisiteTokens(value)
  if (colors.length < 2) return []
  const [first, second] = colors
  return [first, { label: 'interchangeable with', kind: 'loop' }, second]
}

function textToken(value: string | undefined): SummaryToken[] {
  const label = value?.trim()
  return label ? [{ label }] : []
}

export function cardFactionTokens(card: SearchableCard): SummaryToken[] {
  if ('factionId' in card) return factionToken(card.factionId, 'factionName' in card ? card.factionName : undefined)
  if (card.type === 'plot') return card.factionIds.flatMap((id) => factionToken(id))
  return []
}

export const EXPANSION_OPTIONS: Array<{ id: ExpansionId; label: string }> = [
  { id: 'pok', label: 'PoK' },
  { id: 'codex1', label: 'Codex 1' },
  { id: 'codex2', label: 'Codex 2' },
  { id: 'codex3', label: 'Codex 3' },
  { id: 'codex4', label: 'Codex 4' },
  { id: 'thundersEdge', label: "Thunder's Edge" },
  { id: 'twilightsFall', label: "Twilight's Fall" },
]

export const COMPONENT_TYPES: ComponentTypeDefinition[] = [
  {
    slug: 'strategy-cards',
    aliases: ['strategy', 'strategy_cards'],
    category: 'strategy',
    label: 'Strategy Cards',
    shortLabel: 'Strategy',
    description: 'Initiative order, primary text, secondary text, and color lanes.',
    facets: [
      { key: 'initiative', label: 'Initiative', getValues: (card) => (card.type === 'strategy' ? text(card.initiative) : []) },
      { key: 'color', label: 'Color', getValues: (card) => (card.type === 'strategy' ? text(card.color) : []) },
    ],
  },
  {
    slug: 'action-cards',
    aliases: ['action', 'action_cards'],
    category: 'action',
    label: 'Action Cards',
    shortLabel: 'Actions',
    description: 'Timing windows, quantities, and tactical effects.',
    facets: [
      { key: 'timing', label: 'Timing', getValues: (card) => (card.type === 'action' ? text(card.timing) : []) },
      { key: 'version', label: 'Set', getValues: (card) => ('version' in card ? text(card.version) : []) },
    ],
  },
  {
    slug: 'agendas',
    aliases: ['agenda', 'edicts'],
    category: 'agenda',
    label: 'Agendas & Edicts',
    shortLabel: 'Agendas',
    description: 'Political deck effects grouped by law, directive, edict, and elect target.',
    facets: [
      { key: 'agendaType', label: 'Type', getValues: (card) => (card.type === 'agenda' ? text(card.agendaType) : []) },
      { key: 'elect', label: 'Elect', getValues: (card) => (card.type === 'agenda' ? text(card.elect) : []) },
    ],
  },
  {
    slug: 'public-objectives',
    aliases: ['public_objective', 'public_objectives'],
    category: 'public_objective',
    label: 'Public Objectives',
    shortLabel: 'Public',
    description: 'Stage, point value, and scoring condition.',
    facets: [
      { key: 'stage', label: 'Stage', getValues: (card) => (card.type === 'public_objective' ? text(card.stage) : []) },
      { key: 'points', label: 'Points', getValues: (card) => (card.type === 'public_objective' ? text(card.points) : []) },
    ],
  },
  {
    slug: 'secret-objectives',
    aliases: ['secret_objective', 'secret_objectives'],
    category: 'secret_objective',
    label: 'Secret Objectives',
    shortLabel: 'Secrets',
    description: 'Action, status, and agenda phase scoring windows.',
    facets: [
      { key: 'whenToScore', label: 'Score Window', getValues: (card) => (card.type === 'secret_objective' ? text(card.whenToScore) : []) },
      { key: 'points', label: 'Points', getValues: (card) => (card.type === 'secret_objective' ? text(card.points) : []) },
    ],
  },
  {
    slug: 'planets',
    aliases: ['planet', 'legendary_planet', 'legendary-planets', 'legendary_planets'],
    category: 'legendary_planet',
    label: 'Legendary Planets',
    shortLabel: 'Planets',
    description: 'Planet traits, resources, influence, acquisition notes, and abilities.',
    facets: [
      { key: 'trait', label: 'Trait', getValues: (card) => (card.type === 'legendary_planet' ? text(card.trait) : []) },
      { key: 'faction', label: 'Faction', getValues: faction },
      { key: 'technology', label: 'Tech Specialty', getValues: (card) => (card.type === 'legendary_planet' ? text(card.technology) : []) },
    ],
  },
  {
    slug: 'exploration',
    aliases: ['explore'],
    category: 'exploration',
    label: 'Exploration',
    shortLabel: 'Explore',
    description: 'Cultural, hazardous, industrial, and frontier exploration cards.',
    facets: [
      { key: 'explorationType', label: 'Deck', getValues: (card) => (card.type === 'exploration' ? text(card.explorationType) : []) },
      { key: 'quantity', label: 'Quantity', getValues: (card) => (card.type === 'exploration' ? text(card.quantity) : []) },
    ],
  },
  {
    slug: 'relics',
    aliases: ['relic'],
    category: 'relic',
    label: 'Relics',
    shortLabel: 'Relics',
    description: 'Relic deck effects and availability by expansion.',
    facets: [
      { key: 'version', label: 'Set', getValues: (card) => ('version' in card ? text(card.version) : []) },
      { key: 'quantity', label: 'Quantity', getValues: (card) => (card.type === 'exploration' ? text(card.quantity) : []) },
    ],
  },
  {
    slug: 'faction-abilities',
    aliases: ['faction_ability', 'abilities'],
    category: 'faction_ability',
    label: 'Faction Abilities',
    shortLabel: 'Abilities',
    description: 'Core faction rules, Twilight’s Fall ability variants, and tech types.',
    facets: [
      { key: 'faction', label: 'Faction', getValues: faction },
      { key: 'techType', label: 'Tech Type', getValues: (card) => (card.type === 'faction_ability' ? text(card.techType) : []) },
    ],
  },
  {
    slug: 'faction-leaders',
    aliases: ['faction_leader', 'leaders', 'genomes', 'paradigms'],
    category: 'faction_leader',
    label: 'Faction Leaders',
    shortLabel: 'Leaders',
    description: 'Agents, commanders, heroes, genomes, paradigms, unlocks, and abilities.',
    facets: [
      { key: 'leaderType', label: 'Type', getValues: (card) => (card.type === 'faction_leader' ? text(card.leaderType) : []) },
      { key: 'faction', label: 'Faction', getValues: faction },
    ],
  },
  {
    slug: 'promissory-notes',
    aliases: ['promissory_note', 'promissory_notes'],
    category: 'promissory_note',
    label: 'Promissory Notes',
    shortLabel: 'Notes',
    description: 'General and faction-specific promissory notes.',
    facets: [
      { key: 'faction', label: 'Faction', getValues: faction },
      { key: 'version', label: 'Set', getValues: (card) => ('version' in card ? text(card.version) : []) },
    ],
  },
  {
    slug: 'breakthroughs',
    aliases: ['breakthrough'],
    category: 'breakthrough',
    label: 'Breakthroughs',
    shortLabel: 'Breakthroughs',
    description: 'Thunder’s Edge faction breakthrough effects and synergy requirements.',
    facets: [
      { key: 'faction', label: 'Faction', getValues: faction },
      { key: 'synergy', label: 'Synergy', getValues: (card) => (card.type === 'breakthrough' ? text(card.synergy) : []) },
    ],
  },
  {
    slug: 'technologies',
    aliases: ['technology', 'tech'],
    category: 'technology',
    label: 'Technologies',
    shortLabel: 'Tech',
    description: 'General, faction, and unit upgrade technologies by color and prerequisites.',
    facets: [
      { key: 'techType', label: 'Type', getValues: (card) => (card.type === 'technology' ? text(card.techType) : []) },
      { key: 'faction', label: 'Faction', getValues: faction },
      { key: 'prerequisites', label: 'Prereqs', getValues: (card) => (card.type === 'technology' ? text(card.prerequisites) : []) },
    ],
  },
  {
    slug: 'galactic-events',
    aliases: ['galactic_event', 'galactic_events'],
    category: 'galactic_event',
    label: 'Galactic Events',
    shortLabel: 'Events',
    description: 'Thunder’s Edge event deck entries and PoK requirements.',
    facets: [
      { key: 'requiresPok', label: 'Requires PoK', getValues: (card) => (card.type === 'galactic_event' ? [card.requiresPok ? 'Yes' : 'No'] : []) },
      { key: 'version', label: 'Set', getValues: (card) => ('version' in card ? text(card.version) : []) },
    ],
  },
  {
    slug: 'plots',
    aliases: ['plot'],
    category: 'plot',
    label: 'Plots',
    shortLabel: 'Plots',
    description: 'Plot cards and faction associations.',
    facets: [
      { key: 'factionIds', label: 'Faction', getValues: (card) => (card.type === 'plot' ? card.factionIds : []) },
      { key: 'version', label: 'Set', getValues: (card) => ('version' in card ? text(card.version) : []) },
    ],
  },
  {
    slug: 'units',
    aliases: ['unit', 'upgrades'],
    category: 'unit',
    label: 'Units & Upgrades',
    shortLabel: 'Units',
    description: 'General units, faction units, mechs, flagships, and unit upgrade technologies.',
    facets: [
      { key: 'unit', label: 'Unit', getValues: (card) => (card.type === 'unit' || card.type === 'technology' ? text(card.unit) : []) },
      { key: 'faction', label: 'Faction', getValues: faction },
      { key: 'techType', label: 'Upgrade Type', getValues: (card) => (card.type === 'technology' ? text(card.techType) : []) },
    ],
  },
]

export function findComponentType(slug: string): ComponentTypeDefinition | undefined {
  const normalized = slug.trim().toLowerCase().replace(/_/g, '-')
  return COMPONENT_TYPES.find((type) => type.slug === normalized || type.aliases.includes(normalized) || type.aliases.includes(slug))
}

export function facetOptions(cards: SearchableCard[], facet: FacetDefinition): string[] {
  return [...new Set(cards.flatMap((card) => facet.getValues(card)).filter(Boolean))].sort((a, b) => a.localeCompare(b))
}

export function applyFacetFilters(cards: SearchableCard[], definition: ComponentTypeDefinition, params: URLSearchParams): SearchableCard[] {
  return definition.facets.reduce((result, facet) => {
    const selected = params.get(facet.key)
    if (!selected) return result
    return result.filter((card) => facet.getValues(card).includes(selected))
  }, cards)
}

export function applyFacetSelections(cards: SearchableCard[], definition: ComponentTypeDefinition, selections: Record<string, string>): SearchableCard[] {
  return definition.facets.reduce((result, facet) => {
    const selected = selections[facet.key]
    if (!selected) return result
    return result.filter((card) => facet.getValues(card).includes(selected))
  }, cards)
}

export function cardSummary(card: SearchableCard): string {
  if (card.type === 'strategy') return `Initiative ${card.initiative} · ${card.color}`
  if (card.type === 'technology') return [card.techType, card.factionName ?? card.factionId, card.prerequisites].filter(Boolean).join(' · ')
  if (card.type === 'unit') return [card.unit, card.factionName ?? card.factionId, card.cost ? `Cost ${card.cost}` : ''].filter(Boolean).join(' · ')
  if (card.type === 'faction_leader') return [card.leaderType, card.factionName ?? card.factionId].filter(Boolean).join(' · ')
  if (card.type === 'faction_ability') return [card.factionName ?? card.factionId, card.techType].filter(Boolean).join(' · ')
  if (card.type === 'public_objective') return [`Stage ${card.stage}`, `${card.points} VP`].join(' · ')
  if (card.type === 'secret_objective') return [card.whenToScore, `${card.points} VP`].filter(Boolean).join(' · ')
  if (card.type === 'agenda') return [card.agendaType, card.elect].filter(Boolean).join(' · ')
  if (card.type === 'exploration') return [card.explorationType, card.quantity ? `x${card.quantity}` : ''].filter(Boolean).join(' · ')
  if (card.type === 'legendary_planet') return [card.trait, `${card.resources}/${card.influence}`, card.factionName].filter(Boolean).join(' · ')
  if (card.type === 'promissory_note') return (card.factionName ?? card.factionId) || 'General'
  if (card.type === 'breakthrough') return [card.factionName ?? card.factionId, card.synergy].filter(Boolean).join(' · ')
  if (card.type === 'plot') return card.factionIds.join(' · ')
  return card.searchText
}

export function cardAbilityTokens(card: SearchableCard): SummaryToken[] {
  if (card.type === 'breakthrough') {
    const synergy = synergyTokens(card.synergy)
    return synergy.length ? synergy : textToken(card.synergy)
  }
  return []
}

export function cardSummaryTokens(card: SearchableCard): SummaryToken[] {
  if (card.type === 'strategy') return [...textToken(`Initiative ${card.initiative}`), ...techTypeToken(card.color)]
  if (card.type === 'technology') return techTypeToken(card.techType)
  if (card.type === 'unit') return [...textToken(card.unit), ...textToken(card.cost ? `Cost ${card.cost}` : '')]
  if (card.type === 'faction_leader') return textToken(card.leaderType)
  if (card.type === 'faction_ability') return techTypeToken(card.techType)
  if (card.type === 'public_objective') return [...textToken(`Stage ${card.stage}`), ...textToken(`${card.points} VP`)]
  if (card.type === 'secret_objective') return [...textToken(card.whenToScore), ...textToken(`${card.points} VP`)]
  if (card.type === 'agenda') return [...textToken(card.agendaType), ...textToken(card.elect)]
  if (card.type === 'exploration') return [...iconIfAvailable(card.explorationType, EXPLORATION_TYPE_ICONS), ...textToken(card.quantity ? `x${card.quantity}` : '')]
  if (card.type === 'legendary_planet') {
    return [
      ...iconIfAvailable(card.trait, PLANET_TRAIT_ICONS),
      ...textToken(`${card.resources}/${card.influence}`),
    ]
  }
  if (card.type === 'promissory_note') return card.factionId.trim() ? [] : textToken('General')
  if (card.type === 'breakthrough') return []
  if (card.type === 'plot') return []
  return textToken(card.searchText)
}

function unitBody(card: Extract<SearchableCard, { type: 'unit' }>): string {
  const stats = [
    card.move ? `Move ${card.move}` : '',
    card.combat ? `Combat ${card.combat}` : '',
    card.capacity ? `Capacity ${card.capacity}` : '',
  ].filter(Boolean)
  const abilities = [card.textAbilities, card.unitAbilities].filter(Boolean)
  return [...stats, ...abilities].join(' · ')
}

export function cardBody(card: SearchableCard): string {
  if (card.type === 'unit') return unitBody(card)
  if ('effect' in card && card.effect) return card.effect
  if ('text' in card && card.text) return card.text
  if ('ability' in card && card.ability) return card.ability
  if ('condition' in card && card.condition) return card.condition
  if ('primary' in card && card.primary) return card.primary
  if ('abilityName' in card && card.abilityName) return card.abilityName
  return card.searchText
}
