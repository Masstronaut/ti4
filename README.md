# TI4 Lookup

## What is this?

TI4 Lookup is a lightweight, fast companion for **Twilight Imperium 4th Edition** and its expansions. Search and browse action cards, strategy cards, agendas, objectives, faction abilities, technologies, exploration cards, and more — and, during a game, track a session to get faction-aware reminders, exploration odds, objective progress, a semantic map, and combat estimates. All from a browser, all offline.

## Motivation

I wanted to make this because all of the existing solutions for component lookup are too slow. Googling "lightwave ti4" brings up a host of fan content and low-resolution pictures. My girlfriend keeps asking what the primary of Warfare is and it takes way too long for me to find something to show her. I wanted something built for speed: minimal dependencies, fast fuzzy search, and instant filtering by expansion and faction.

## Companion features

Lookup works with no setup at all. Recording a game unlocks the context-aware features; every field stays optional and unrecorded facts stay **unknown** rather than being read as zero or absent.

| Route | What it does |
|-------|--------------|
| `/search`, `/components/*` | Fuzzy search and category browsing with a shared focus panel and technology kanban |
| `/now` | Pick what's happening ("Ground combat", "Take control of a planet") and see the effects you own that trigger, with timing first |
| `/game` | Sessions, players, factions, technologies; export/import; one-step undo |
| `/game/faction/[id]` | One consistent reference layout per faction: setup, starting technologies as full cards, unit roster with stats, leaders, breakthrough, promissory notes |
| `/explore` | Cultural / Hazardous / Industrial / Frontier deck odds, including draw-two-choose-one maths, driven by the components you actually have |
| `/objectives` | Structured public-objective evaluation: satisfied, not satisfied, or unknown — with evidence and what's still missing |
| `/map` | Incremental hex map with true adjacency, partial-knowledge tiles, and resource/influence/ownership/structure overlays |
| `/combat` | Seeded Monte Carlo space and ground combat estimates with survivor distributions |

Every faction is a first-class citizen. The Clan of Saar are the standing regression test for that: their Floating Factory is a space dock that lives in the **space area** and moves like a ship, and Nomadic decouples scoring from home-planet control. Structure queries, objective evaluation, the map model, and the combat simulator are all written so those rules work rather than being flattened by a convenient assumption.

## Offline

The app is an installable PWA. A service worker precaches the app shell and every reference CSV on install, and caches images on first use so the initial install stays small. Load the app once while online, then it works offline — including an installed home-screen launch.

## Data model note

Sessions store only stable ids and reference static definitions from the CSV catalog; rules text is never copied into saved games. The schema is versioned with explicit forward migrations, and a payload that fails to load is quarantined rather than discarded.

## CSVs

| File | Description |
|------|-------------|
| [action_cards.csv](client/public/action_cards.csv) | Action cards |
| [agendas.csv](client/public/agendas.csv) | Agenda cards (Twilight's Fall Edict cards) |
| [breakthroughs.csv](client/public/breakthroughs.csv) | Breakthrough cards |
| [exploration.csv](client/public/exploration.csv) | Exploration cards |
| [faction_abilities.csv](client/public/faction_abilities.csv) | Faction abilities (Twilight's Fall Abilities) |
| [faction_leaders.csv](client/public/faction_leaders.csv) | Faction leaders (Twilight's Fall Genomes & Paradigms) |
| [factions.csv](client/public/factions.csv) | Faction metadata |
| [galactic_events.csv](client/public/galactic_events.csv) | Galactic events |
| [legendary_planets.csv](client/public/legendary_planets.csv) | Legendary planets |
| [objectives.csv](client/public/objectives.csv) | Public & secret objectives |
| [planet_traits.csv](client/public/planet_traits.csv) | Planet traits |
| [plots.csv](client/public/plots.csv) | Plot cards |
| [promissory_notes.csv](client/public/promissory_notes.csv) | Promissory notes |
| [strategy_cards.csv](client/public/strategy_cards.csv) | Strategy cards |
| [tech_types.csv](client/public/tech_types.csv) | Tech type metadata |
| [technologies.csv](client/public/technologies.csv) | Technologies |
| [units.csv](client/public/units.csv) | Units |

## App File Structure

```
client/
├── package.json
├── svelte.config.js
├── vite.config.ts
├── public/
│   ├── *.csv                  # Data files (see table above)
│   ├── manifest.webmanifest   # PWA manifest
│   ├── icons/                 # Installable app icons (incl. maskable)
│   └── images/                # Faction icons, tech colors, planet traits
├── src/
│   ├── app.html
│   ├── styles.css             # Mobile-first design tokens and shell layout
│   ├── types.ts               # CSV row types and the CardItem union
│   ├── service-worker.ts      # Offline caching and update handling
│   ├── lib/
│   │   ├── fuzzy.ts           # Shared tiered fuzzy-selection engine
│   │   ├── cardSearch.ts      # Catalog search over the fuzzy engine
│   │   ├── lookup.ts          # Component type definitions, facets, icon tokens
│   │   ├── factions.ts        # Faction overview / unit stack pairing
│   │   ├── technology.ts      # Prerequisite parsing and kanban relations
│   │   ├── pwa.svelte.ts      # Install, update, and offline state
│   │   ├── *.svelte           # RecordCard, FocusPanel, TechnologyBoard, FactionOverview
│   │   ├── ui/                # TabBar, PwaBanner, FuzzySelect
│   │   ├── session/           # Canonical session model
│   │   │   ├── types.ts       #   partial-by-design state, unknown ≠ absent
│   │   │   ├── schema.ts      #   creation, validation, versioned migrations
│   │   │   ├── mutations.ts   #   the one mutation vocabulary + event log
│   │   │   ├── storage.ts     #   local persistence, recovery, export/import
│   │   │   └── store.svelte.ts#   reactive store with autosave and undo
│   │   └── game/              # Deterministic domain engines (pure, offline)
│   │       ├── factionSetup.ts#   canonical faction setup and reference
│   │       ├── exploration.ts #   deck odds and component-driven modifiers
│   │       ├── combat.ts      #   seeded Monte Carlo simulator
│   │       ├── hex.ts         #   hex geometry, adjacency, wormholes
│   │       ├── tiles.ts       #   semantic map queries over partial state
│   │       ├── objectives.ts  #   structured objective evaluation + evidence
│   │       ├── reminders.ts   #   scenario reminder engine
│   │       └── *Data.ts       #   reviewed structured rules data
│   ├── routes/                # SvelteKit routes (see feature table above)
│   └── server/                # CSV catalog, query/filter API, MCP server, tests
└── scripts/generate-sitemap.js
```

## Development

```sh
cd client
npm install
npm run dev      # dev server
npm test         # node:test suites across src/**/*.test.ts
npm run check    # svelte-check
npm run build    # production build
```

## Credits

- [scharney](https://github.com/scharney) for hand-transcribing the Twilight's Fall components and contributing the initial integration
- Social image background: [X-ray: NASA/CXC/PSU/L.Townsley et al; Optical: UKIRT; Infrared: NASA/JPL-Caltech](https://chandra.si.edu/photo/2016/ngc6357/)
- Social image font: [Science Gothic, Designed by: Thomas Phinney, Vassil Kateliev, Brandon Buerkle (via Google Fonts)](https://fonts.google.com/specimen/Science+Gothic)
- Data sources: [AsyncTI4/TI4_map_generator_bot](https://github.com/AsyncTI4/TI4_map_generator_bot) and the [Twilight Imperium Wiki on fandom.com](https://twilight-imperium.fandom.com/wiki/Twilight_Imperium_Wiki)
- [Twilight Imperium 4th Edition](https://www.fantasyflightgames.com/en/products/twilight-imperium-fourth-edition/), property of [Fantasy Flight Games](https://www.fantasyflightgames.com/en/index/)