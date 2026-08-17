import type { SearchableCard } from '../server/categories'

export const TECHNOLOGY_COLORS = ['blue', 'yellow', 'green', 'red'] as const

export type TechnologyColor = (typeof TECHNOLOGY_COLORS)[number]

export interface TechnologyColumn {
  prereqCount: number
  technologies: SearchableCard[]
}

export type TechnologyRelation = 'selected' | 'candidate' | 'dependent' | 'muted' | 'normal'

function normalize(value: string): string {
  return value.trim().toLowerCase()
}

export function isTechnologyColor(value: string): value is TechnologyColor {
  return (TECHNOLOGY_COLORS as readonly string[]).includes(value)
}

export function parseTechnologyPrerequisites(value: string | undefined): TechnologyColor[] {
  const inner = (value ?? '').replace(/^\[|\]$/g, '').trim()
  if (!inner) return []
  return inner
    .split(',')
    .map((item) => normalize(item))
    .filter(isTechnologyColor)
}

export function technologyColor(card: SearchableCard): TechnologyColor | undefined {
  if (card.type !== 'technology') return undefined
  const type = normalize(card.techType ?? '')
  return isTechnologyColor(type) ? type : undefined
}

export function technologyPrereqCount(card: SearchableCard): number {
  return card.type === 'technology' ? parseTechnologyPrerequisites(card.prerequisites).length : 0
}

function technologySortValue(card: SearchableCard): number {
  const color = technologyColor(card)
  if (color) return TECHNOLOGY_COLORS.indexOf(color)
  if (card.type === 'technology' && normalize(card.techType) === 'unit upgrade') return TECHNOLOGY_COLORS.length
  return TECHNOLOGY_COLORS.length + 1
}

export function technologyRelation(card: SearchableCard, selected: SearchableCard | undefined): TechnologyRelation {
  if (!selected || card.type !== 'technology' || selected.type !== 'technology') return 'normal'
  if (card.id === selected.id) return 'selected'

  const cardCount = technologyPrereqCount(card)
  const selectedCount = technologyPrereqCount(selected)
  const cardColor = technologyColor(card)
  const selectedColor = technologyColor(selected)
  const selectedPrereqs = parseTechnologyPrerequisites(selected.prerequisites)
  const cardPrereqs = parseTechnologyPrerequisites(card.prerequisites)

  if (cardCount < selectedCount) return cardColor && selectedPrereqs.includes(cardColor) ? 'candidate' : 'muted'
  if (cardCount > selectedCount) return selectedColor && cardPrereqs.includes(selectedColor) ? 'dependent' : 'muted'
  return 'muted'
}

export function orderTechnologiesForSelection(cards: SearchableCard[], selected: SearchableCard | undefined): SearchableCard[] {
  return [...cards].sort((a, b) => {
    const relationRank: Record<TechnologyRelation, number> = {
      selected: 0,
      candidate: 1,
      dependent: 1,
      normal: 2,
      muted: 3,
    }
    const relationCompare = relationRank[technologyRelation(a, selected)] - relationRank[technologyRelation(b, selected)]
    if (relationCompare !== 0) return relationCompare
    const colorCompare = technologySortValue(a) - technologySortValue(b)
    if (colorCompare !== 0) return colorCompare
    return a.name.localeCompare(b.name)
  })
}

export function technologyColumns(cards: SearchableCard[], selectedId = ''): TechnologyColumn[] {
  const technologies = cards.filter((card) => card.type === 'technology')
  const selected = technologies.find((card) => card.id === selectedId)
  const grouped = new Map<number, SearchableCard[]>()

  for (const technology of technologies) {
    const count = technologyPrereqCount(technology)
    grouped.set(count, [...(grouped.get(count) ?? []), technology])
  }

  return [...grouped.entries()]
    .sort(([a], [b]) => a - b)
    .map(([prereqCount, columnCards]) => ({
      prereqCount,
      technologies: orderTechnologiesForSelection(columnCards, selected),
    }))
}
