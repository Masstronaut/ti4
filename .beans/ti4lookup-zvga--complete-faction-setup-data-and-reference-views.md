---
# ti4lookup-zvga
title: Complete faction setup data and reference views
status: completed
type: feature
priority: normal
created_at: 2026-08-17T07:28:17Z
updated_at: 2026-08-18T18:56:00Z
blocked_by:
    - ti4lookup-qlm9
    - ti4lookup-fktd
---

# Complete Faction Setup Data and Reference Views

## Goal

Make every faction quickly understandable through one consistent reference layout and connect that reference to current-session players. A user should answer questions such as “what does their agent do?” or “which technologies did they start with?” within approximately two taps.

## Canonical Faction Setup Dataset

Build or update a validated CSV or JSON dataset covering every supported faction and ruleset, including:

* Starting technologies, represented by stable technology IDs.
* Starting units and faction-specific replacements where available.
* Commodity value and other setup facts.
* Faction abilities.
* Faction technologies and unit upgrades.
* Agent, commander, and hero.
* Breakthrough.
* Promissory note and flagship/mech where included in the reference scope.
* Expansion/source, version, and errata provenance.

Starting technologies must resolve to full technology definitions so the UI displays complete cards, not duplicated names or stale copied rules text. Validate references and explicitly represent factions with setup choices or unusual starting-tech rules.

## Faction Reference Layout

Use one predictable, responsive layout for all factions containing:

* Setup summary and starting technologies as full detail cards.
* Faction abilities.
* Complete unit roster with combat, move, capacity, cost, sustain, bombardment, space cannon, production, and other applicable stats.
* Base and upgraded/faction-specific unit relationships.
* Faction technologies and unit technologies.
* Agent, commander, hero, and unlock conditions.
* Breakthrough.
* Other core faction components included in the dataset.

Lead with compact summaries and progressively disclose full rules. Preserve the current visual aesthetic while making sections easy to scan on a phone.

## Current-Session Access

* Show session players/factions from the canonical persistent state.
* Provide a fast player strip/list from the game and map experiences.
* Opening a player leads directly to that faction reference, contextualized with the player's recorded technologies and component states.
* Reach another current player's agent, leaders, starting technologies, or unit data in roughly two taps.
* Distinguish canonical starting components from currently recorded acquisitions.
* Work with partially configured sessions and unknown player technology.

## Acceptance Criteria

* Every supported faction has validated structured setup data.
* Starting technology references resolve to canonical full technology records.
* Setup choices and exceptional faction rules are represented without lossy free text where practical.
* Every faction uses a consistent reference layout.
* Unit statistics and faction-specific replacements/upgrades are complete and correctly paired.
* Starting tech cards, abilities, faction techs, leaders, breakthrough, and relevant units are visible from one faction view.
* Any current-session faction is reachable in approximately two taps from primary game/map context.
* Session views show both canonical starting facts and recorded current technology/state without conflating them.
* Dataset schema/reference validation and representative faction snapshots are tested.

## Summary of Changes

Added `src/lib/game/factionSetup.ts`: a canonical setup dataset derived from `factions.csv` and resolved against the technology catalog, plus one consistent reference layout for every faction.

Starting technologies resolve to full technology records rather than duplicated names or copied rules text, and every faction now resolves with zero unresolved technology names. Setup choices and exceptional rules are structural, not lossy free text: `fixed`, `choose` (with full records for each option), `none`, `special` (Keleres, Deepwrought, Obsidian), and `unspecified`. Starting fleets and home systems parse into structured counts and printed planet values.

Unit rosters pair faction replacements with the correct upgrade tier and derive placement from the unit's own rules data, so the Clan of Saar's Floating Factory is correctly classified as a space-area mobile structure while other factions keep planet-bound space docks — with no faction special-casing. `buildFactionSessionView` keeps canonical starting facts distinct from recorded acquisitions and never reports a starting technology as missing when knowledge is partial.

The `/game/faction/[id]` route renders the layout, and the layout context strip plus the `/game` player list make any current-session faction reachable in two taps. 14 tests cover parsing, catalog-wide validation, Saar, and the session view.
