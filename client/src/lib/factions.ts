import type { SearchableCard } from '../server/categories'

export interface FactionOverview {
  factionId: string
  factionName: string
  leaders: SearchableCard[]
  mech: SearchableCard | undefined
  units: SearchableCard[]
  unitStacks: FactionUnitStack[]
  abilities: SearchableCard[]
  technologies: SearchableCard[]
  breakthroughs: SearchableCard[]
}

export interface FactionUnitStack {
  unit: string
  base: SearchableCard
  upgrade: SearchableCard | undefined
}

const LEADER_ORDER = ['agent', 'commander', 'hero', 'genome', 'paradigm']
const UNIT_ORDER = ['flagship', 'war sun', 'dreadnought', 'carrier', 'cruiser', 'destroyer', 'fighter', 'infantry', 'pds', 'space dock']

function normalized(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

function factionIdOf(card: SearchableCard | undefined): string {
  if (!card) return ''
  if ('factionId' in card && card.factionId?.trim()) return card.factionId.trim()
  if (card.type === 'plot' && card.factionIds.length === 1) return card.factionIds[0]
  return ''
}

function factionNameOf(cards: SearchableCard[], factionId: string): string {
  const card = cards.find((candidate) => 'factionId' in candidate && candidate.factionId === factionId && 'factionName' in candidate && candidate.factionName)
  return card && 'factionName' in card && card.factionName ? card.factionName : factionId
}

function factionCards(cards: SearchableCard[], factionId: string): SearchableCard[] {
  return cards.filter((card) => {
    if ('factionId' in card && card.factionId === factionId) return true
    return card.type === 'plot' && card.factionIds.includes(factionId)
  })
}

function orderIndex(order: string[], value: string): number {
  const index = order.indexOf(normalized(value))
  return index >= 0 ? index : 999
}

function sortLeaders(cards: SearchableCard[]): SearchableCard[] {
  return [...cards].sort((a, b) => {
    if (a.type !== 'faction_leader' || b.type !== 'faction_leader') return a.name.localeCompare(b.name)
    const typeCompare = orderIndex(LEADER_ORDER, a.leaderType) - orderIndex(LEADER_ORDER, b.leaderType)
    return typeCompare || a.name.localeCompare(b.name)
  })
}

function sortUnits(cards: SearchableCard[]): SearchableCard[] {
  return [...cards].sort((a, b) => {
    if (a.type !== 'unit' || b.type !== 'unit') return a.name.localeCompare(b.name)
    const unitCompare = orderIndex(UNIT_ORDER, a.unit) - orderIndex(UNIT_ORDER, b.unit)
    return unitCompare || a.name.localeCompare(b.name)
  })
}

function unitUpgradeFor(cards: SearchableCard[], factionId: string, unit: string): SearchableCard | undefined {
  const upgrades = cards.filter(
    (card) => card.type === 'technology' && normalized(card.techType) === 'unit upgrade' && normalized(card.unit) === normalized(unit),
  )
  return upgrades.find((card) => card.type === 'technology' && card.factionId === factionId) ?? upgrades.find((card) => card.type === 'technology' && !card.factionId)
}

function factionUnitFor(cards: SearchableCard[], factionId: string, unit: string): SearchableCard | undefined {
  const units = cards.filter((card) => card.type === 'unit' && normalized(card.unit) === normalized(unit))
  return units.find((card) => card.type === 'unit' && card.factionId === factionId) ?? units.find((card) => card.type === 'unit' && !card.factionId)
}

function factionUnitStacks(cards: SearchableCard[], factionId: string): FactionUnitStack[] {
  const unitTypes = new Set(cards.filter((card) => card.type === 'unit').map((card) => normalized(card.unit)).filter(Boolean))
  return [...unitTypes]
    .filter((unit) => unit !== 'mech')
    .map((unit) => {
      const base = factionUnitFor(cards, factionId, unit)
      return base ? { unit, base, upgrade: unitUpgradeFor(cards, factionId, unit) } : undefined
    })
    .filter((stack): stack is FactionUnitStack => Boolean(stack))
    .sort((a, b) => orderIndex(UNIT_ORDER, a.unit) - orderIndex(UNIT_ORDER, b.unit) || a.base.name.localeCompare(b.base.name))
}

export function focusedFactionId(card: SearchableCard | undefined): string {
  return factionIdOf(card)
}

export function factionOverview(cards: SearchableCard[], focusedCard: SearchableCard | undefined): FactionOverview | undefined {
  const factionId = factionIdOf(focusedCard)
  if (!factionId) return undefined

  const cardsForFaction = factionCards(cards, factionId)
  const units = cardsForFaction.filter((card) => card.type === 'unit')
  const mech = units.find((card) => card.type === 'unit' && normalized(card.unit) === 'mech')

  return {
    factionId,
    factionName: factionNameOf(cardsForFaction, factionId),
    leaders: sortLeaders(cardsForFaction.filter((card) => card.type === 'faction_leader')),
    mech,
    units: sortUnits(units.filter((card) => !(card.type === 'unit' && normalized(card.unit) === 'mech'))),
    unitStacks: factionUnitStacks(cards, factionId),
    abilities: cardsForFaction.filter((card) => card.type === 'faction_ability').sort((a, b) => a.name.localeCompare(b.name)),
    technologies: cardsForFaction
      .filter((card) => card.type === 'technology' && normalized(card.techType) !== 'unit upgrade')
      .sort((a, b) => a.name.localeCompare(b.name)),
    breakthroughs: cardsForFaction.filter((card) => card.type === 'breakthrough').sort((a, b) => a.name.localeCompare(b.name)),
  }
}
