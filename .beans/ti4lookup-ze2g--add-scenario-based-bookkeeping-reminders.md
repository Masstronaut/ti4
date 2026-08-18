---
# ti4lookup-ze2g
title: Add scenario-based bookkeeping reminders
status: completed
type: feature
priority: normal
created_at: 2026-08-17T06:17:46Z
updated_at: 2026-08-18T18:56:00Z
blocked_by:
    - ti4lookup-6s8u
    - ti4lookup-fktd
---

# Scenario-Based Bookkeeping Reminders

## Feature Goal

Add a bookkeeping assistant to the existing TI4 lookup app that prevents players from forgetting owned abilities, timing windows, exhausts, unlocks, and limited-use effects.

Given lightweight player state and a selected game scenario, show what the player should remember right now. Secondarily, expose relevant unavailable or acquirable effects without distracting from owned, usable abilities.

This feature does not play the game, reproduce the board, adjudicate every condition, or recommend strategy. It extends the current reference experience with deterministic, context-sensitive reminders.

The core product principle is:

> Model rules precisely while modeling game state loosely.

## User Outcome

A player can open the companion during a physical game, select a scenario such as **Ground Combat**, immediately recognize relevant effects, optionally mark one used, and put the phone down within approximately 3–5 seconds.

Common scenarios should reveal useful information in one tap from the main companion experience and support an ability action in no more than two taps total.

## Design Principles

### Minimize Input

Track only state with substantial reminder value:

* Current faction.
* Owned technologies and faction technologies.
* Leaders and unlock state.
* Breakthrough state.
* Relics and selected optional components.
* Ready, exhausted, used, locked, unlocked, and purged state.
* Round number when needed for reset behavior.

Do not require fleet, unit-location, planet-control, opponent-position, combat-roll, or transaction simulation. Command tokens, trade goods, commodities, opponent public state, and global effects may be optional extensions rather than prerequisites for reminders.

### Optimize for Recognition

If a requirement depends on untracked board state, show it as a concise user check rather than collecting more state. For example:

> Requires one of your infantry to be present.

The user determines whether that condition applies.

### Preserve Decisions, Remove Bookkeeping Errors

Surface when and how an effect may apply without recommending whether using it is strategically correct. Prioritize errors such as forgotten timing windows, ready agents, exhausted technology, once-per-round effects, and unlock opportunities.

### Keep the Phone Interaction Brief

Default flow:

```text
Open app → tap scenario → read reminders → optionally tap Use → put phone down
```

This feature must follow the mobile UX and existing-aesthetic constraints in `ti4lookup-6s8u`.

## Feature Surface

### Scenario Launcher

Provide quick access to human-readable scenarios rather than exposing raw rules events. Likely high-frequency scenarios include:

* Start turn / end turn.
* Activate a system.
* Move ships.
* Space combat / won space combat.
* Ground combat / won ground combat.
* Take control of a planet.
* Explore a planet.
* Produce units.
* Research technology.
* Gain trade goods / make a transaction.
* Strategy card primary or secondary.
* Agenda revealed / voting / agenda resolved.
* Start status phase / score objectives / end round.

The most-used scenarios should be immediately reachable and may become user-customizable. Global search should match scenarios, components, and timing descriptions as an escape hatch.

### Scenario Results

Results appear in this order:

1. **Available Now:** Owned and usable effects. Always expanded and first.
2. **Owned, but Unavailable:** Exhausted, used, locked, purged, or otherwise unavailable effects. Collapsed by default.
3. **You Could Acquire:** Relevant unowned components and concise acquisition distance or requirement. Visually secondary and collapsed by default.

An effect card leads with:

1. The timing reminder.
2. The source component.
3. A short user-check requirement, if any.
4. Current availability and applicable state action.

Full source rules text remains available with one tap but is not shown by default. Timing should be more visually prominent than the component name because remembering **when** is the primary bookkeeping problem.

### Quick Lookup and Guided Sequence

**Quick Lookup** is the default. Selecting **Ground Combat**, for example, shows relevant effects grouped by broad windows such as before combat, each round, after combat, on destruction, and on victory.

An optional **Guided Sequence** may walk through precise timing for complex sequences such as tactical actions, space combat, ground combat, and agenda resolution. Guided mode must never be required for normal use and may be deferred until the quick lookup experience is successful.

### My Stuff

Provide lightweight management for:

* Faction setup.
* Technologies.
* Leaders and their states.
* Breakthrough.
* Relics.
* Optional tracked components.

Adding a component should use fuzzy search and require only a short query plus one selection. Faction setup should add faction abilities, leaders, breakthrough, and faction technologies with appropriate initial state and visible unlock requirements.

### Pinned Reminders

Allow users to mark an effect as something they frequently forget. Relevant pinned effects may appear prominently in scenario results and on the main companion screen. This personalization must remain secondary to timing relevance.

## Rules and Effect Model

The reminder capability should consume deterministic structured component data rather than interpreting rules with an LLM at runtime. The exact implementation may adapt to the existing catalog, but it must support concepts equivalent to:

```ts
type ComponentDefinition = {
  id: string
  name: string
  type: ComponentType
  factionId?: string
  expansion: string
  rulesText: string
  effects: EffectDefinition[]
  acquisition?: AcquisitionRule
  source?: { product: string; version?: string }
}

type EffectDefinition = {
  id: string
  componentId: string
  trigger: Trigger
  timing?: Timing
  conditions: Condition[]
  optional: boolean
  usage?: UsageRule
  cost?: Cost[]
  resolution?: StateMutation[]
  displayText: string
  priority?: number
}
```

A component may produce multiple independently triggered effects. Preserve original rules text, source, version, and errata provenance so users can inspect authoritative wording.

## Condition Evaluation

Each condition declares how it is evaluated:

```ts
type Condition = {
  description: string
  evaluability: "automatic" | "userCheck" | "informational"
  predicate?: Predicate
}
```

* **Automatic:** Known from tracked state, such as ownership, ready state, unlock state, faction, or usage this round.
* **User check:** Depends on intentionally untracked board state, such as infantry presence or planet trait.
* **Informational:** Surface unusual restrictions without pretending the app can adjudicate them.

This distinction is required to prevent the reminder feature from becoming a board-state simulator.

## Canonical Event Taxonomy

Effects attach to canonical events. Scenarios map one or more events into language and groupings useful at the table. The initial taxonomy must cover the MVP component dataset and be extensible as ingestion reveals missing windows.

### Lifecycle and phases

```text
GAME_START, ROUND_START, ROUND_END
PHASE_START, PHASE_END
TURN_START, TURN_END, PLAYER_PASSES
STRATEGY_PHASE_START, STRATEGY_CARD_SELECTED, ALL_STRATEGY_CARDS_SELECTED, STRATEGY_PHASE_END
ACTION_PHASE_START, ACTION_START, ACTION_END
STATUS_PHASE_START, STATUS_PHASE_END
```

### Actions and tactical sequence

```text
TACTICAL_ACTION, STRATEGIC_ACTION, COMPONENT_ACTION
SYSTEM_ACTIVATED
MOVEMENT_START, SHIP_MOVED, MOVEMENT_END
SPACE_CANNON_OFFENSE
SPACE_COMBAT_START, SPACE_COMBAT_ROUND_START, COMBAT_DICE_ROLLED, HITS_ASSIGNED
UNIT_DESTROYED, SUSTAIN_DAMAGE, RETREAT_DECLARED
SPACE_COMBAT_ROUND_END, SPACE_COMBAT_WON, SPACE_COMBAT_END
INVASION_START, BOMBARDMENT, COMMIT_GROUND_FORCES, SPACE_CANNON_DEFENSE
GROUND_COMBAT_START, GROUND_COMBAT_ROUND_START, GROUND_COMBAT_ROUND_END
GROUND_COMBAT_WON, GROUND_COMBAT_END
PLANET_CONTROL_GAINED, PLANET_CONTROL_LOST
PRODUCTION_START, UNIT_PRODUCED, PRODUCTION_END
TACTICAL_ACTION_END
```

### Research, exploration, economy, and strategy cards

```text
RESEARCH_START, TECHNOLOGY_RESEARCHED, UNIT_UPGRADE_RESEARCHED, RESEARCH_END
PLANET_EXPLORED, EXPLORATION_CARD_RESOLVED
FRAGMENT_GAINED, FRAGMENT_PURGED, RELIC_GAINED, RELIC_USED
TRADE_GOODS_GAINED, TRADE_GOODS_SPENT
COMMODITIES_REPLENISHED, COMMODITIES_GAINED, COMMODITIES_TRADED
COMMAND_TOKEN_GAINED, COMMAND_TOKEN_SPENT
PLANET_EXHAUSTED, PLANET_READIED
TRANSACTION_START, TRANSACTION_END
STRATEGY_CARD_PRIMARY_START, STRATEGY_CARD_PRIMARY_END
STRATEGY_CARD_SECONDARY_START, STRATEGY_CARD_SECONDARY_END
```

### Agenda and status

```text
AGENDA_PHASE_START, AGENDA_REVEALED
BEFORE_VOTING, VOTING_START, VOTE_CAST, VOTING_END
AGENDA_OUTCOME_DETERMINED, AGENDA_RESOLVED, AGENDA_PHASE_END
OBJECTIVE_SCORING, PUBLIC_OBJECTIVE_SCORED, SECRET_OBJECTIVE_SCORED
PUBLIC_OBJECTIVE_REVEALED, ACTION_CARDS_DRAWN
COMMAND_TOKENS_REMOVED, COMMAND_TOKENS_GAINED, COMMAND_TOKENS_REDISTRIBUTED
COMPONENTS_READIED, UNITS_REPAIRED, STRATEGY_CARDS_RETURNED
```

Event context may carry details such as the specific strategy card. The UI must not expose this raw taxonomy unless useful for rule details.

## Lightweight Session State

Support a persisted session model equivalent to:

```ts
type GameSession = {
  id: string
  ruleset: {
    prophecyOfKings: boolean
    thundersEdge: boolean
    codices: string[]
  }
  round: number
  player: PlayerState
  opponents?: OpponentState[]
  globalComponents?: ComponentInstance[]
}

type PlayerState = {
  factionId: string
  components: ComponentInstance[]
  strategyCardId?: string
  commandTokens?: { tactics: number; fleet: number; strategy: number }
  tradeGoods?: number
  commodities?: number
}

type ComponentInstance = {
  componentId: string
  owned: boolean
  readyState?: "ready" | "exhausted"
  unlockState?: "locked" | "unlocked"
  usageState?: "available" | "usedThisTurn" | "usedThisRound" | "usedThisGame"
  purged?: boolean
  counters?: Record<string, number>
}
```

Optional numeric bookkeeping must not be required for the core reminder engine.

## State Actions, History, and Undo

Where an effect has a deterministic bookkeeping consequence, its action may apply a mutation such as:

```text
READY_COMPONENT
EXHAUST_COMPONENT
LOCK_COMPONENT
UNLOCK_COMPONENT
PURGE_COMPONENT
MARK_USED_THIS_TURN
MARK_USED_THIS_ROUND
MARK_USED_THIS_GAME
INCREMENT_COUNTER
DECREMENT_COUNTER
ADD_COMPONENT
REMOVE_COMPONENT
```

Every mutation must create a lightweight timestamped event-log entry. Undoing the most recent mutation is an MVP requirement because physical games involve mistakes, rewinds, and corrected rulings.

Turn and round transitions should reset applicable usage state and ready components only when rules data explicitly calls for it.

## Unlock and Acquisition Guidance

Display leader and breakthrough unlock requirements. Automatically recognize conditions derivable from tracked state; otherwise prompt that an unlock may be available and allow one-tap confirmation. Do not require proof of board-dependent unlock conditions.

For unowned technologies and other acquirable effects, show concise acquisition information where reliable, such as prerequisite colors and approximate prerequisite distance. MVP need not perfectly model every prerequisite bypass.

## Local-First Performance

* Normal rule queries run locally with no network dependency during play.
* Target scenario results appearing within 100 ms after a tap on representative phones.
* Persist session and mutation history locally.
* Coordinate offline behavior with the PWA feature `ti4lookup-ihk9`, but the reminder domain must not depend on live network calls.
* Use large touch targets and avoid tiny controls.
* Keep persistent access to Home, Search, My Stuff, and Game context without deep navigation.

## Component Ingestion and Validation

Treat rules ingestion as reviewed structured data work:

```text
Authoritative rules text
→ Component definition
→ Parse effects
→ Assign triggers and conditions
→ Assign usage and state mutations
→ Manual verification
→ Schema validation
→ Tests
→ Published component data
```

AI may assist authoring but must not interpret applicability at runtime.

Each effect requires coverage showing that it:

* Appears in correct scenarios and not unrelated scenarios.
* Appears only when owned unless listed as acquirable.
* Reflects ready, exhausted, unlock, usage, and purge state correctly.
* Applies and reverses deterministic state mutations correctly.
* Returns after the appropriate reset event.
* Preserves source rules text and provenance.

Snapshot tests may validate component-to-timing mappings.

## MVP Scope

### Included

* Faction selection and setup.
* Faction abilities and faction technologies.
* Technologies and unit upgrades.
* Agent, commander, hero, and breakthrough state.
* Ready/exhausted, locked/unlocked, used, and purged state.
* Canonical timing taxonomy sufficient for included components.
* Human scenario launcher and quick lookup.
* Available Now and owned/unavailable result groups.
* Relevant acquirable technologies/components where acquisition data is reliable.
* Use, Exhaust, Unlock, and Purge actions.
* Local persistence, mutation history, and one-step undo.
* Search across scenarios, components, and timing descriptions.
* Complete verified component data for explicitly supported rulesets.

### Deferred

* Guided sequences, unless needed to validate the underlying event model.
* Action cards and promissory notes held in hand.
* Detailed opponent public state.
* Global laws and persistent agenda effects.
* Objective/scoring assistant.
* Contextual round dashboard.
* Full relic and temporary-component lifecycle beyond what MVP data supports.

### Explicitly Excluded

* Complete board representation.
* Fleet and planet ownership tracking.
* Automatic combat resolution.
* Opponent unit tracking.
* Strategic recommendations or AI move suggestions.
* Automatic victory-point routing or threat assessment.

## Acceptance Criteria

* From the primary companion screen, a common scenario reveals relevant reminders in one tap.
* Available, owned-but-unavailable, and acquirable effects are clearly separated and correctly ordered.
* Timing is the most prominent information on each reminder.
* Board-dependent conditions appear as concise user checks and do not trigger extra required data entry.
* The engine derives results deterministically from component rules, lightweight session state, and selected scenario.
* Component usage actions update local state and history.
* The most recent state change can be undone.
* Faction setup initializes relevant components and states.
* Unlock opportunities are surfaced without requiring full board verification.
* Search finds scenarios, component names, and timing descriptions.
* Common scenario queries complete locally within the performance target.
* The reminder workflow remains usable without tracking fleets, planets, combat details, or opponents.
* Original rules text and source/version provenance are available from every structured effect.
* The complete supported component dataset passes schema and scenario-mapping validation.

## UX Success Criterion

The feature succeeds when this workflow takes approximately 3–5 seconds:

> Ground combat is happening → open the companion → tap **Ground Combat** → see **AFTER YOU WIN — Dacxive Animators** → put the phone away.

It fails if the user must update fleet state, select a planet, add an opponent, record infantry, enter rolls, or answer a questionnaire before seeing the reminder.

## Current-Context View Clarification

The primary scenario launcher must explicitly support selecting what is happening now, including:

* Combat involving the local player versus combat between other players.
* Start and end of round.
* Start and end of the local player's turn.
* Start and end of another player's turn.
* Other lifecycle, action, combat, exploration, strategy-card, agenda, and status scenarios defined above.

When another player is acting, event context should identify the active/participating players where known so effects whose ownership or trigger depends on “you,” “another player,” or combat participation are filtered correctly. The view should show components the local player owns that may trigger, be activated, or require a reminder in that context, including agents and technologies such as Dacxive Animators. It must remain useful when participant or board details are unknown by surfacing user-check conditions rather than requiring exhaustive input.

## Summary of Changes

Added `src/lib/game/events.ts`, `scenarios.ts`, `effectData.ts`, `reminders.ts` and the `/now` route. The rules are modelled precisely and the game state loosely, exactly as the spec requires.

`events.ts` implements the full canonical event taxonomy. `scenarios.ts` maps it to 28 human scenarios and models who is acting, so effects gated on "you", "another player", or combat participation filter correctly — Captain Mendosa appears on another player's activation while Scavenge does not. `effectData.ts` holds 54 components and 69 effects with preserved rules text and source provenance, each condition declaring `automatic`, `userCheck` or `informational` evaluability so board-dependent requirements surface as a short check instead of demanding more data entry.

`getReminders` returns Available Now, Owned but Unavailable, and You Could Acquire in that order, with timing as the most prominent field. State actions emit the existing session mutations, so use, exhaust, unlock and purge flow through the same event log and one-step undo. Turn and round resets are declared per effect rather than applied blanket. Pinned reminders and search across scenarios, components and timing descriptions are supported. Everything is deterministic and local.

Clan of Saar coverage is complete: Scavenge, Nomadic, Chaos Mapping, Floating Factory I and II including the blockade warning, Captain Mendosa, Rowl Sarrig (whose 3-space-dock unlock counts space-area docks), Gurno Aggero, Scavenger Zeta, Son of Ragh, Ragh's Call and Deorbit Barrage.
