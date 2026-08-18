---
# ti4lookup-fktd
title: Persist rich game session state locally
status: completed
type: feature
priority: normal
created_at: 2026-08-17T07:26:32Z
updated_at: 2026-08-18T18:56:00Z
blocked_by:
    - ti4lookup-ihk9
---

# Persistent Game Session State

## Goal

Allow players to incrementally record a current TI game and have that state survive reloads, browser restarts, offline use, and installed-PWA launches. This shared session model should support later map analysis, objective comprehension, reminders, faction lookup, and combat simulation.

## Tracked State

The model must support, without requiring every field:

* Participating players, seat/order, color, and faction.
* Which player/faction is the local user.
* Ruleset and enabled expansions.
* Round and optional current turn/phase context.
* Map tile placement and orientation.
* Technologies owned by the user and other players.
* Units and structures placed in systems or on planets, including type, count, owner, and damaged state where relevant.
* Attachments, structures, sleeper tokens, frontier tokens, and other map markers needed by downstream features.
* Player component state such as leaders, relics, breakthroughs, exhausted/ready, used, locked/unlocked, and purged state.

## Partial and Incremental State

All state is partial by design. Unknown must be represented distinctly from zero, none, or false. A player can begin with only factions, then progressively add map, technology, plastic, attachments, or other facts as they become relevant. Downstream features must communicate uncertainty rather than assume omitted data is absent.

## Persistence and Data Integrity

* Persist locally with a versioned schema and explicit migrations.
* Restore the active session automatically after reload.
* Support multiple named sessions and deliberate deletion/reset.
* Keep mutations atomic and resilient to interrupted writes.
* Preserve the most recent valid state if migration or loading fails.
* Provide export/import backup using a portable JSON format.
* Coordinate offline storage with `ti4lookup-ihk9`; no account or network should be required.
* Record enough mutation history to support undo for high-frequency edits.

## Domain Requirements

* Use stable IDs shared with faction, technology, unit, tile, planet, and component catalogs.
* Separate static component definitions from per-session instances.
* Allow later schema extension without invalidating existing sessions.
* Expose selectors/queries so features consume a consistent state model rather than maintaining parallel copies.
* Track provenance or confidence where useful, such as user-entered versus inferred state.

## UX Requirements

* Creating a session should require only ruleset, player count/factions as known, and identification of the local player; all other setup is optional.
* Autosave edits without a separate save workflow.
* Show clear feedback that changes are saved locally.
* Use fuzzy component selection per the dedicated fuzzy-input feature.
* Make correction and undo faster than re-entering data.

## Acceptance Criteria

* An active game session survives reload, browser restart, offline launch, and application update.
* Players/factions, map tiles, technologies, and plastic placements can be added incrementally.
* Unknown information remains unknown and is not interpreted as zero or absence.
* The local player is explicitly identifiable.
* Each plastic placement records system/planet location, unit type, count, owner, and relevant state.
* Static definitions are not duplicated into each saved session.
* Multiple sessions can be created, resumed, exported, imported, and deleted.
* Schema migrations are tested against representative older sessions.
* Downstream features can query one canonical session state.
* Core persistence works entirely offline.

## Summary of Changes

Added the canonical persistent session model under `src/lib/session/`.

`types.ts` makes the state partial by design: `undefined` always means unknown, never zero, none, or false. Tiles carry an explicit `known` / `unknown` / `empty` tri-state, and player technology carries `complete` / `partial` knowledge so downstream features cannot read absence as certainty. Structures live in `HexTile.spaceUnits` as well as on planets, which is what lets the Clan of Saar's Floating Factory occupy the space area.

`schema.ts` handles creation, normalisation, and versioned forward migration (v1 to v2 implemented and tested); `mutations.ts` defines the single mutation vocabulary, applies immutably, and appends a timestamped event-log entry; `storage.ts` persists one key per session so writes are atomic, rebuilds the index after a torn write, and quarantines rather than deletes an unreadable payload so the most recent valid session survives; `store.svelte.ts` autosaves, exposes save status, and keeps a bounded snapshot stack for one-step undo. Export/import round-trips through portable JSON. Sessions reference catalog ids only and never copy rules text.

18 tests cover partial state, incremental entry, space-area placement, persistence across restart, multiple sessions, corruption recovery, migration, and export/import.
