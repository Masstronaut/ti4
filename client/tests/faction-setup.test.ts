import { flushSync, mount, unmount } from 'svelte'
import { beforeEach, describe, expect, test, vi } from 'vitest'

import actionCardsCsv from '../public/action_cards.csv?raw'
import agendasCsv from '../public/agendas.csv?raw'
import breakthroughsCsv from '../public/breakthroughs.csv?raw'
import explorationCsv from '../public/exploration.csv?raw'
import factionAbilitiesCsv from '../public/faction_abilities.csv?raw'
import factionLeadersCsv from '../public/faction_leaders.csv?raw'
import factionsCsv from '../public/factions.csv?raw'
import galacticEventsCsv from '../public/galactic_events.csv?raw'
import legendaryPlanetsCsv from '../public/legendary_planets.csv?raw'
import objectivesCsv from '../public/objectives.csv?raw'
import plotsCsv from '../public/plots.csv?raw'
import promissoryNotesCsv from '../public/promissory_notes.csv?raw'
import strategyCardsCsv from '../public/strategy_cards.csv?raw'
import technologiesCsv from '../public/technologies.csv?raw'
import unitsCsv from '../public/units.csv?raw'

import FactionPage from '../src/routes/game/faction/[id]/+page.svelte'
import { buildCatalogFromCsvTexts } from '../src/server/catalog'
import type { FactionReference } from '../src/lib/game/factionSetup'
import {
  buildFactionReference,
  buildFactionSessionView,
  buildFactionSetup,
  parseHomeSystem,
  parseStartingFleet,
  parseStartingTechnologyRule,
} from '../src/lib/game/factionSetup'
import type { SearchableCard } from '../src/server/categories'

vi.mock('$app/navigation', () => ({ goto: () => Promise.resolve() }))

const catalog = buildCatalogFromCsvTexts({
  action: actionCardsCsv,
  agenda: agendasCsv,
  breakthroughs: breakthroughsCsv,
  exploration: explorationCsv,
  factionAbilities: factionAbilitiesCsv,
  factionLeaders: factionLeadersCsv,
  factions: factionsCsv,
  galacticEvents: galacticEventsCsv,
  legendaryPlanets: legendaryPlanetsCsv,
  objectives: objectivesCsv,
  plots: plotsCsv,
  promissoryNotes: promissoryNotesCsv,
  strategy: strategyCardsCsv,
  technologies: technologiesCsv,
  units: unitsCsv,
})

const cardsById = new Map(catalog.cards.map((card) => [card.id, card]))
const knownUnitTypes = new Set(
  catalog.cards.filter((card) => card.type === 'unit').map((card) => card.unit.trim().toLowerCase()),
)

function faction(id: string) {
  const found = catalog.factions.find((candidate) => candidate.id === id)
  expect(found, `faction ${id} must exist in the catalog`).toBeTruthy()
  return found!
}

function reference(id: string): FactionReference {
  return buildFactionReference(faction(id), catalog.cards)
}

/** Factions whose ruleset ships no setup facts yet; validated separately below. */
const setupDataFactions = catalog.factions.filter((entry) => entry.startingTechnologies || entry.homeSystem)
const twilightsFallFactions = catalog.factions.filter((entry) => !entry.startingTechnologies && !entry.homeSystem)
/** Sol and Titans ship no standalone faction technologies — their unique techs are all unit upgrades. */
const noStandaloneTechFactions = new Set(['sol', 'titans'])

describe('catalog-wide setup validation', () => {
  test('every supported faction resolves starting technologies with zero unresolved names', () => {
    const problems: string[] = []
    for (const entry of catalog.factions) {
      const setup = buildFactionSetup(entry, catalog.cards)
      if (setup.unresolvedTechnologyNames.length > 0) {
        problems.push(`${entry.id}: ${setup.unresolvedTechnologyNames.join(', ')}`)
      }
    }
    expect(problems).toEqual([])
  })

  test('starting technologies resolve to canonical full technology records, not copied text', () => {
    for (const entry of setupDataFactions) {
      const setup = buildFactionSetup(entry, catalog.cards)
      for (const card of [...setup.startingTechnologies, ...setup.startingTechnologyOptions]) {
        expect(card.type, `${entry.id} → ${card.name}`).toBe('technology')
        if (card.type !== 'technology') continue
        expect(card.id.startsWith('technology:'), `${entry.id} → ${card.id}`).toBe(true)
        expect(card.effect.length, `${entry.id} → ${card.name} must carry full rules text`).toBeGreaterThan(20)
        // Canonical record: the exact object from the catalog, not a duplicate copy.
        expect(cardsById.get(card.id) === card, `${entry.id} → ${card.name} must be the catalog record`).toBe(true)
      }
      const names = setup.startingTechnologies.map((card) => card.name.toLowerCase())
      expect(new Set(names).size, `${entry.id} duplicates starting tech names`).toBe(names.length)
    }
  })

  test('every faction carries version provenance and a commodity value', () => {
    for (const entry of catalog.factions) {
      expect(entry.version.trim().length, `${entry.id} needs an expansion/version source`).toBeGreaterThan(0)
      const setup = buildFactionSetup(entry, catalog.cards)
      expect(setup.version).toBe(entry.version)
      expect(setup.commodities, `${entry.id} commodities`).toBeGreaterThan(0)
    }
  })

  test('starting fleets parse into structured counts over known unit types', () => {
    const fleetless = ['obsidian']
    for (const entry of setupDataFactions) {
      if (fleetless.includes(entry.id)) continue
      const setup = buildFactionSetup(entry, catalog.cards)
      // Muaat's printed start is the smallest at four distinct entries (1 War Sun, 2 Fighters, 4 Infantry, 1 Space Dock).
      expect(setup.startingFleet.length, `${entry.id} starting fleet`).toBeGreaterThanOrEqual(4)
      let total = 0
      for (const piece of setup.startingFleet) {
        expect(piece.count, `${entry.id} → ${piece.unit}`).toBeGreaterThanOrEqual(1)
        expect(knownUnitTypes.has(piece.unit), `${entry.id} unknown unit "${piece.unit}"`).toBe(true)
        total += piece.count
      }
      expect(total, `${entry.id} fleet size`).toBeGreaterThanOrEqual(6)
    }
  })

  test('home systems parse into named planets', () => {
    const systemless = ['keleres', 'obsidian']
    for (const entry of setupDataFactions) {
      if (systemless.includes(entry.id)) continue
      const setup = buildFactionSetup(entry, catalog.cards)
      expect(setup.homePlanets.length, `${entry.id} home planets`).toBeGreaterThanOrEqual(1)
      for (const planet of setup.homePlanets) {
        expect(planet.name.length, `${entry.id} planet name`).toBeGreaterThan(0)
      }
    }
  })

  test('every data-complete faction exposes abilities, faction techs, leaders, breakthrough and promissory note', () => {
    for (const entry of setupDataFactions) {
      const ref = buildFactionReference(entry, catalog.cards)
      expect(ref.abilities.length, `${entry.id} abilities`).toBeGreaterThanOrEqual(2)
      if (!noStandaloneTechFactions.has(entry.id)) {
        expect(ref.factionTechnologies.length, `${entry.id} faction technologies`).toBeGreaterThanOrEqual(1)
      }
      expect(ref.agent, `${entry.id} agent`).toBeTruthy()
      expect(ref.commander, `${entry.id} commander`).toBeTruthy()
      expect(ref.hero, `${entry.id} hero`).toBeTruthy()
      expect(ref.breakthroughs.length, `${entry.id} breakthrough`).toBeGreaterThanOrEqual(1)
      expect(ref.promissoryNotes.length, `${entry.id} promissory note`).toBeGreaterThanOrEqual(1)
    }
  })

  test('twilights fall factions explicitly mark their setup as unspecified rather than inventing facts', () => {
    expect(twilightsFallFactions.length).toBeGreaterThan(0)
    for (const entry of twilightsFallFactions) {
      const setup = buildFactionSetup(entry, catalog.cards)
      expect(setup.startingTechnologyRule.kind).toBe('unspecified')
      expect(setup.startingTechnologies).toEqual([])
      expect(setup.startingFleet).toEqual([])
      expect(setup.homePlanets).toEqual([])
    }
  })
})

describe('setup choices are structural, not lossy free text', () => {
  test('rule parser produces all five kinds', () => {
    expect(parseStartingTechnologyRule('Antimass Deflectors')).toEqual({
      kind: 'fixed',
      names: ['Antimass Deflectors'],
    })
    expect(parseStartingTechnologyRule('Choose two of: A, B, C')).toEqual({
      kind: 'choose',
      count: 2,
      names: ['A', 'B', 'C'],
    })
    expect(parseStartingTechnologyRule('Choose three of: A and B')).toEqual({ kind: 'choose', count: 3, names: ['A', 'B'] })
    expect(parseStartingTechnologyRule('None')).toEqual({ kind: 'none' })
    expect(parseStartingTechnologyRule('')).toEqual({ kind: 'unspecified' })
    expect(parseStartingTechnologyRule('During setup, research technology twice')).toMatchObject({ kind: 'special' })
    expect(parseStartingTechnologyRule('Setup is done as The Firmament faction')).toMatchObject({ kind: 'special' })
  })

  test('the dataset only uses structural kinds and places every exceptional faction under special', () => {
    const kinds = new Set<string>()
    for (const entry of catalog.factions) {
      kinds.add(buildFactionSetup(entry, catalog.cards).startingTechnologyRule.kind)
    }
    expect([...kinds].sort()).toEqual(['choose', 'fixed', 'none', 'special', 'unspecified'])

    expect(buildFactionSetup(faction('keleres'), catalog.cards).startingTechnologyRule).toMatchObject({
      kind: 'special',
    })
    expect(buildFactionSetup(faction('deepwrought'), catalog.cards).startingTechnologyRule).toMatchObject({
      kind: 'special',
    })
    expect(buildFactionSetup(faction('obsidian'), catalog.cards).startingTechnologyRule).toMatchObject({
      kind: 'special',
    })
    expect(buildFactionSetup(faction('sardakk'), catalog.cards).startingTechnologyRule).toEqual({ kind: 'none' })

    const winnu = buildFactionSetup(faction('winnu'), catalog.cards)
    expect(winnu.startingTechnologyRule).toMatchObject({ kind: 'choose', count: 1 })
    expect(winnu.startingTechnologyOptions).toHaveLength(8)
  })
})

describe('parsing printed setup text', () => {
  test('starting fleets become ordered structured counts with singular unit names', () => {
    expect(parseStartingFleet('2 Carriers, 1 Cruiser, 2 Fighters, 4 Infantry, 1 Space Dock')).toEqual([
      { count: 2, unit: 'carrier' },
      { count: 1, unit: 'cruiser' },
      { count: 2, unit: 'fighter' },
      { count: 4, unit: 'infantry' },
      { count: 1, unit: 'space dock' },
    ])
    expect(parseStartingFleet('1 War Sun, 2 Fighters')).toContainEqual({ count: 1, unit: 'war sun' })
    expect(parseStartingFleet(undefined)).toEqual([])
  })

  test('home systems keep printed resource/influence values', () => {
    expect(parseHomeSystem('Lisis II 1/0, Ragh 2/1')).toEqual([
      { name: 'Lisis II', resources: 1, influence: 0 },
      { name: 'Ragh', resources: 2, influence: 1 },
    ])
    expect(parseHomeSystem('Mecatol Rex')).toEqual([{ name: 'Mecatol Rex' }])
  })

  test('saar fleet and home system survive into the structured setup', () => {
    const setup = buildFactionSetup(faction('saar'), catalog.cards)
    expect(setup.startingFleet).toEqual([
      { count: 2, unit: 'carrier' },
      { count: 1, unit: 'cruiser' },
      { count: 2, unit: 'fighter' },
      { count: 4, unit: 'infantry' },
      { count: 1, unit: 'space dock' },
    ])
    expect(setup.homePlanets).toEqual([
      { name: 'Lisis II', resources: 1, influence: 0 },
      { name: 'Ragh', resources: 2, influence: 1 },
    ])
  })
})

describe('unit rosters pair replacements with upgrade tiers by properties alone', () => {
  test('every roster pairs each base unit with an upgrade of the same unit type', () => {
    for (const entry of setupDataFactions) {
      const ref = buildFactionReference(entry, catalog.cards)
      expect(ref.units.length, `${entry.id} roster`).toBeGreaterThanOrEqual(4)
      for (const profile of ref.units) {
        expect(profile.base.type, `${entry.id}/${profile.unit}`).toBe('unit')
        if (profile.base.type !== 'unit') continue
        expect(profile.base.unit.toLowerCase(), `${entry.id}/${profile.unit} base pairing`).toBe(profile.unit)
        if (profile.upgrade) {
          expect(profile.upgrade.type, `${entry.id}/${profile.unit} upgrade kind`).toBe('technology')
          if (profile.upgrade.type !== 'technology') continue
          expect(profile.upgrade.techType?.toLowerCase(), `${entry.id}/${profile.unit} upgrade tier`).toBe('unit upgrade')
          expect(profile.upgrade.unit.toLowerCase(), `${entry.id}/${profile.unit} upgrade pairing`).toBe(profile.unit)
        }
      }
    }
  })

  test('placement derives from unit rules text, so any faction with a space-area dock is classified as space', () => {
    const spaceAreaDock: SearchableCard[] = [
      ...catalog.cards.filter((card) => card.type !== 'unit' || card.unit.toLowerCase() !== 'space dock'),
      {
        id: 'unit:test-space-dock:sol',
        type: 'unit',
        name: 'Orbital Relay I',
        factionId: 'sol',
        unit: 'space dock',
        cost: '4',
        combat: '',
        move: '',
        capacity: '',
        textAbilities: 'This unit is placed in the space area instead of on a planet. It can move and retreat as if it were a ship.',
        unitAbilities: 'PRODUCTION 4.',
        version: 'test',
        searchText: '',
      } as unknown as SearchableCard,
    ]
    const solRef = buildFactionReference(faction('sol'), spaceAreaDock)
    const solDock = solRef.units.find((profile) => profile.unit === 'space dock')
    expect(solDock?.placement).toBe('space')
    expect(solDock?.mobileStructure).toBe(true)

    const planetBoundDock: SearchableCard[] = [
      ...catalog.cards.filter((card) => card.type !== 'unit' || card.unit.toLowerCase() !== 'space dock'),
      {
        id: 'unit:test-planet-dock:saar',
        type: 'unit',
        name: 'Grounded Yard',
        factionId: 'saar',
        unit: 'space dock',
        cost: '4',
        combat: '',
        move: '',
        capacity: '',
        textAbilities: "This unit's PRODUCTION value is equal to 2 more than the resource value of this planet.",
        unitAbilities: 'PRODUCTION X.',
        version: 'test',
        searchText: '',
      } as unknown as SearchableCard,
    ]
    const saarRef = buildFactionReference(faction('saar'), planetBoundDock)
    const saarDock = saarRef.units.find((profile) => profile.unit === 'space dock')
    expect(saarDock?.placement).toBe('planet')
    expect(saarDock?.mobileStructure).toBe(false)
  })

  test('classification matches the printed rules for every faction with no special-casing', () => {
    for (const entry of catalog.factions) {
      const ref = buildFactionReference(entry, catalog.cards)
      for (const profile of ref.units) {
        const rulesText = [
          profile.base.type === 'unit' ? profile.base.textAbilities : '',
          profile.upgrade?.type === 'technology' ? profile.upgrade.effect : '',
        ]
          .join(' ')
          .toLowerCase()
        const printsSpaceArea =
          rulesText.includes('placed in the space area') || rulesText.includes('placed in a space area')
        const structure = ['space dock', 'pds'].includes(profile.unit)

        if (printsSpaceArea) {
          expect(profile.placement, `${entry.id}/${profile.unit}`).toBe('space')
          expect(profile.mobileStructure, `${entry.id}/${profile.unit}`).toBe(true)
        } else if (structure) {
          expect(profile.placement, `${entry.id}/${profile.unit}`).toBe('planet')
          expect(profile.mobileStructure, `${entry.id}/${profile.unit}`).toBe(false)
        }
      }
    }

    const saarDock = reference('saar').units.find((profile) => profile.unit === 'space dock')
    expect(saarDock?.base.name).toBe('Floating Factory I')
    expect(saarDock?.upgrade?.name).toBe('Floating Factory II')
    expect(saarDock?.placement).toBe('space')
    expect(saarDock?.mobileStructure).toBe(true)

    const solDock = reference('sol').units.find((profile) => profile.unit === 'space dock')
    expect(solDock?.placement).toBe('planet')
    expect(solDock?.mobileStructure).toBe(false)
  })
})

describe('buildFactionSessionView separates canonical setup from session state', () => {
  const saarReference = reference('saar')

  test('acquired technologies never include canonical starting technologies', () => {
    const starting = saarReference.setup.startingTechnologies
    const chaosMapping = saarReference.factionTechnologies.find((card) => card.name === 'Chaos Mapping')!
    const view = buildFactionSessionView(saarReference, [starting[0]!.id, chaosMapping.id], 'complete')

    expect(view.reference).toBe(saarReference)
    expect(view.startingTechnologyIds).toEqual(starting.map((card) => card.id))
    expect(view.acquiredTechnologyIds).toEqual([chaosMapping.id])
    expect(view.missingStartingTechnologyIds).toEqual([])
  })

  test('complete knowledge reports exactly the unrecorded starting technologies', () => {
    const starting = saarReference.setup.startingTechnologies
    const view = buildFactionSessionView(saarReference, [], 'complete')
    expect(view.missingStartingTechnologyIds).toEqual(starting.map((card) => card.id))
  })

  test('partial knowledge never reports a starting technology as missing', () => {
    const view = buildFactionSessionView(saarReference, [], 'partial')
    expect(view.missingStartingTechnologyIds).toEqual([])
    expect(view.acquiredTechnologyIds).toEqual([])
  })

  test('unknown player technology ids do not corrupt the view', () => {
    const starting = saarReference.setup.startingTechnologies
    const view = buildFactionSessionView(saarReference, ['technology:not-a-real-card:x'], 'partial')
    expect(view.acquiredTechnologyIds).toEqual(['technology:not-a-real-card:x'])
    expect(view.startingTechnologyIds).toEqual(starting.map((card) => card.id))
    expect(view.missingStartingTechnologyIds).toEqual([])
  })
})

describe('representative faction snapshots', () => {
  test('The Clan of Saar: fixed start, nomadic fleet, mobile structure', () => {
    const ref = reference('saar')
    expect(ref.setup.factionName).toBe('The Clan of Saar')
    expect(ref.setup.version).toBe('base game')
    expect(ref.setup.commodities).toBe(3)
    expect(ref.setup.startingTechnologyRule).toEqual({ kind: 'fixed', names: ['Antimass Deflectors'] })
    expect(ref.setup.startingTechnologies.map((card) => card.name)).toEqual(['Antimass Deflectors'])
    expect(ref.flagship?.name).toBe('Son of Ragh')
    expect(ref.mech?.name).toBe('Scavenger Zeta')
    expect(ref.agent?.name.startsWith('Captain Mendosa')).toBe(true)
    expect(ref.commander?.name.startsWith('Rowl Sarrig')).toBe(true)
    expect(ref.hero?.name.startsWith('Gurno Aggero')).toBe(true)
    expect(ref.abilities.map((card) => card.name)).toEqual(['Chaos Mapping', 'Nomadic', 'Scavenge'])
    expect(ref.breakthroughs.some((card) => card.name === 'Deorbit Barrage')).toBe(true)
    expect(ref.promissoryNotes.some((card) => card.name === "Raghs Call")).toBe(true)
  })

  test('The Argent Flight: choose-two rule with full records per option', () => {
    const setup = buildFactionSetup(faction('argent'), catalog.cards)
    expect(setup.version).toBe('pok')
    expect(setup.commodities).toBe(3)
    expect(setup.startingTechnologyRule).toEqual({
      kind: 'choose',
      count: 2,
      names: ['Neural Motivator', 'Sarween Tools', 'Plasma Scoring'],
    })
    expect(setup.startingTechnologyOptions.map((card) => card.name).sort()).toEqual([
      'Neural Motivator',
      'Plasma Scoring',
      'Sarween Tools',
    ])
    for (const option of setup.startingTechnologyOptions) {
      expect(option.type).toBe('technology')
      if (option.type !== 'technology') continue
      expect(option.effect.length).toBeGreaterThan(20)
    }
    expect(setup.startingFleet).toEqual([
      { count: 1, unit: 'carrier' },
      { count: 2, unit: 'destroyer' },
      { count: 2, unit: 'fighter' },
      { count: 5, unit: 'infantry' },
      { count: 1, unit: 'space dock' },
      { count: 1, unit: 'pds' },
    ])
    expect(setup.homePlanets).toEqual([
      { name: 'Valk', resources: 2, influence: 0 },
      { name: 'Avar', resources: 1, influence: 1 },
      { name: 'Yiir', resources: 0, influence: 2 },
    ])
  })

  test('The Council Keleres: special setup stays intact instead of becoming fake tech names', () => {
    const ref = reference('keleres')
    expect(ref.setup.version).toBe('codex 3')
    expect(ref.setup.commodities).toBe(2)
    expect(specialRuleText(ref.setup.startingTechnologyRule)).toContain('non-faction technologies')
    expect(ref.setup.startingTechnologies).toEqual([])
    expect(ref.setup.unresolvedTechnologyNames).toEqual([])
    expect(ref.setup.homePlanets[0]?.name).toContain('Same home system')
    expect(ref.setup.startingFleet).toEqual([
      { count: 2, unit: 'carrier' },
      { count: 1, unit: 'cruiser' },
      { count: 2, unit: 'fighter' },
      { count: 2, unit: 'infantry' },
      { count: 1, unit: 'space dock' },
    ])
    expect(ref.agent).toBeTruthy()
    expect(ref.commander).toBeTruthy()
    expect(ref.hero).toBeTruthy()

    const obsidian = buildFactionSetup(faction('obsidian'), catalog.cards)
    expect(specialRuleText(obsidian.startingTechnologyRule)).toContain('The Firmament faction')
  })
})

/** Narrowing helper: the printed rules of a `special` starting-technology rule. */
function specialRuleText(rule: ReturnType<typeof buildFactionSetup>['startingTechnologyRule']): string {
  expect(rule.kind).toBe('special')
  return rule.kind === 'special' ? rule.description : ''
}

describe('/game/faction/[id] page', () => {
  let instance: ReturnType<typeof mount> | null = null

  function mountFactionPage(ref: FactionReference): void {
    const target = document.createElement('div')
    document.body.appendChild(target)
    instance = mount(FactionPage as never, { target, props: { data: { reference: ref } } }) as never
    flushSync()
  }

  beforeEach(() => {
    if (instance) unmount(instance)
    instance = null
    document.body.innerHTML = ''
  })

  test('mounts a representative faction without crashing and renders the consistent layout', () => {
    mountFactionPage(reference('saar'))

    expect(document.querySelector('.page-title')?.textContent).toBe('The Clan of Saar')
    expect(document.querySelector('[aria-label="Setup"]')).toBeTruthy()
    expect(document.body.textContent).toContain('Lisis II')
    expect(document.body.textContent).toContain('Antimass Deflectors')
    expect(document.body.textContent).toContain('2 × carrier')

    expect(document.querySelector('[aria-label="Faction abilities"]')).toBeTruthy()
    expect(document.querySelector('[aria-label="Units"]')?.textContent?.includes('Floating Factory I')).toBe(true)
    expect(document.querySelector('[aria-label="Units"]')?.textContent).toContain('Space area · moves like a ship')
    expect(document.querySelector('[aria-label="Leaders"]')).toBeTruthy()
    expect(document.querySelector('[aria-label="Breakthrough"]')).toBeTruthy()
    expect(document.querySelector('[aria-label="Promissory notes"]')).toBeTruthy()
  })

  test('renders special-setup text and choice options without crashing', () => {
    mountFactionPage(reference('keleres'))
    expect(document.body.textContent).toContain('non-faction technologies')

    mountFactionPage(reference('argent'))
    expect(document.body.textContent).toContain('Choose 2:')
    expect(document.body.textContent).toContain('Neural Motivator')
  })
})
