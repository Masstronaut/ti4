---
# ti4lookup-hvu6
title: Estimate combat outcomes with simulation
status: completed
type: feature
priority: normal
created_at: 2026-08-17T07:29:01Z
updated_at: 2026-08-18T18:56:00Z
blocked_by:
    - ti4lookup-fktd
    - ti4lookup-zvga
---

# Combat Outcome Estimator

## Goal

Estimate TI combat outcomes by running a configurable number of local Monte Carlo simulations using participant factions, recorded technologies, faction abilities, unit variants, and explicitly selected combat forces. Present understandable outcome distributions rather than a single deterministic answer.

## Fast Combat Setup

* Select attacker and defender from the 3–6 players in the active session.
* Default each participant to the faction, technologies, unit upgrades, and relevant component state recorded in the session.
* Allow temporary per-combat overrides without silently mutating persistent player state.
* Add forces with large `−  count  +` controls for each eligible unit type.
* Support space combat and ground combat as distinct modes; invasion sequencing and pre-combat abilities may be staged later or explicitly configured.
* Use faction-specific units/upgrades automatically and show which stats/effects are active.
* Allow configuring simulation count with sensible phone-friendly presets and a clear accuracy/performance tradeoff.

## Simulation Rules

Model round-based combat, including as supported by the structured rules engine:

* Combat dice, multiple dice, rerolls, modifiers, and faction penalties such as Jol-Nar's Fragile.
* Sustain Damage and damaged-unit state.
* Hit assignment and unit destruction.
* Anti-fighter barrage, bombardment, space cannon, and other pre-combat steps when selected and enough context is provided.
* Faction units, unit upgrades, technologies, and abilities that alter combat.
* Mechs and infantry for ground combat.
* Fighters, capacity dependencies, and eligible ships for space combat.
* Retreat only when explicitly configured; do not invent strategic retreat decisions.
* Timing-limited abilities only when their tracked availability and required user-supplied context permit them.

Do not parse component text at simulation time. Combat effects must come from deterministic, reviewed data with explicit timing and resolution semantics.

## Casualty Assignment Policy

Provide a documented default heuristic intended to approximate competent play:

1. Use eligible Sustain Damage when doing so preserves expected combat value and does not conflict with active effects.
2. Destroy low-value screening units such as fighters or infantry before high-value units in ordinary cases.
3. Preserve flagships, dreadnoughts, war suns, and mechs where practical.
4. Respect capacity, damaged state, faction-specific abilities, and effects triggered by sustain/destruction.

A fixed “weakest first” ordering is insufficient for all fleets. Architect casualty choice as a replaceable policy operating on expected combat value and constraints, document known limitations, and allow manual priority overrides in a later iteration. Both sides use the same transparent baseline unless configured otherwise.

## Results

Show at minimum:

* Attacker win probability.
* Defender win probability.
* Draw/mutual-destruction probability where possible.
* Expected rounds to resolution.
* Distribution or representative outcomes of surviving unit compositions for each winner.
* Expected surviving value and common survivor combinations, not only one misleading average fleet.
* Number of simulations, elapsed time, random seed when reproducibility is enabled, and confidence/error indication appropriate to sample size.
* A concise list of technologies, faction abilities, unit variants, and assumptions applied.
* Warnings for unsupported effects or missing context that could materially affect results.

Example headline:

> Player X wins 80% of simulations. Most common winning survivors: 1 dreadnought + 2 fighters.

## Correctness and Reproducibility

* Use a seedable pseudo-random generator for deterministic test fixtures and shareable/reproducible runs.
* Validate basic unit matchups against analytically tractable probabilities.
* Test faction/unit/technology effects independently and in representative combinations.
* Cross-check complex scenarios against a trusted simulator or hand-calculated fixtures where available.
* Keep unsupported interactions explicit rather than silently ignoring them.
* Version simulation rules and component data so saved/shared estimates retain meaning after updates.

## Performance and Execution

* Run locally and offline.
* Keep the UI responsive during simulation, using a worker or equivalent off-main-thread execution when needed.
* Permit cancellation and progressive result updates for large runs.
* Choose a default simulation count that returns useful results quickly on representative phones.
* Avoid unnecessary battery-intensive continuous recomputation; rerun after deliberate changes or with debounce.

## Scope Boundaries

Initial support should clearly define whether it covers only isolated space/ground combat or full tactical-action sequences. Do not assume untracked board context, action-card play, retreat strategy, reinforcement decisions, or arbitrary player choice. Prompt for a small number of material options or declare them unsupported.

## Acceptance Criteria

* Active-session players can be selected as attacker and defender.
* Recorded factions, technologies, unit upgrades, and relevant abilities are applied automatically and visibly.
* Unit counts are editable with touch-friendly decrement/increment controls.
* Space and ground combat simulations resolve round by round.
* Sustain Damage, casualty assignment, faction units, and supported combat modifiers are modeled.
* Jol-Nar Fragile is included in applicable simulations.
* Results include win rates and survivor distributions with simulation-count context.
* Seeded runs are reproducible.
* Unsupported or ambiguous effects produce visible warnings.
* Simulation runs off the main UI path and can be canceled.
* Core matchup and effect fixtures have deterministic tests.
* The estimator works offline and does not mutate session state unless the user explicitly saves an outcome.

## Summary of Changes

Added `src/lib/game/rng.ts`, `combatData.ts`, `combat.ts` and the `/combat` route.

A seedable PRNG makes runs exactly reproducible. Combat effects come from reviewed structured data with explicit timing — rules text is never parsed at simulation time. The simulator resolves space and ground combat round by round with multi-dice units, modifiers, rerolls, faction penalties (Jol-Nar Fragile), Sustain Damage and damaged state, hit assignment, and optional anti-fighter barrage, bombardment and space cannon.

Casualty assignment is a replaceable policy operating on expected combat value rather than a fixed weakest-first ordering: sustain when it preserves value, screen with fighters and infantry, preserve flagships, dreadnoughts, war suns and mechs. Results report attacker/defender/draw probabilities, expected rounds, a survivor-composition distribution, simulation count, elapsed time, seed, margin of error, applied effects, and explicit warnings for unsupported effects. Runs execute in cancellable chunks with progress callbacks and never mutate session state.

Validated against analytic probabilities (destroyer mirror 44.18/44.30/11.52 vs 44.44/44.44/11.11; fighter mirror 44.40/44.40/11.20). The route provides large decrement/increment steppers, phone-friendly simulation-count presets, and cancellation.
