---
# ti4lookup-co62
title: Add incremental semantic hex map
status: completed
type: feature
priority: normal
created_at: 2026-08-17T07:27:03Z
updated_at: 2026-08-18T18:56:00Z
blocked_by:
    - ti4lookup-fktd
---

# Incremental Semantic Hex Map

## Goal

Provide an accurate hex-based TI map that accepts incomplete information and becomes more useful as the player adds data. Setup must be optional and incremental; the map should never demand a complete board transcription before it can render or answer questions.

## Partial Map Model

* Support known, unknown, and empty hex positions as distinct states.
* Add or replace tiles individually at any time.
* Record tile orientation where it matters.
* Permit incomplete rings and disconnected known tiles during entry.
* Add planet attachments, structures, tokens, and plastic only when relevant.
* Never infer absence from missing data.
* Provide a visible completeness/known-data indicator without nagging users to finish setup.

## Geometry and Interaction

* Use true hex geometry and adjacency matching the physical TI board.
* Support pan and zoom with touch gestures, plus accessible controls.
* Keep labels and tap targets usable on phone screens at practical zoom levels.
* Tapping a system opens a concise detail/edit surface; editing should not require leaving the map context.
* Support fast tile selection through fuzzy search and, where possible, recognition by tile number.
* Preserve viewport position and selected overlays during ordinary navigation.

## Visual Analysis Layers

Allow independently toggled or composable overlays for:

* Planet traits: Cultural, Hazardous, and Industrial with established trait colors plus non-color labels/icons.
* Resource totals by planet/system as a heat map.
* Influence totals by planet/system as a heat map.
* Technology specialties by color and planet.
* Legendary planets, wormholes, anomalies, Mecatol Rex, home systems, frontier tokens, and attachments.
* Ownership and plastic presence by player/color.
* Structures such as space docks and PDS.
* Objective-relevant systems supplied by the objective tracker.

Heat-map legends must show scale and unknown-state treatment. Overlays should reveal source values on tap rather than presenting unexplained colors.

## Rendering Architecture

Select rendering technology after prototyping representative phone-scale boards and interactions. SVG, Canvas, CSS/SVG hybrid, Threlte/Three.js, WebGL/WebGPU, and animation libraries such as GSAP are options, not requirements. Prefer the least complex approach that meets performance, accessibility, crispness, layering, hit-testing, and battery constraints. Avoid GPU-heavy rendering solely for visual novelty.

Separate map geometry and semantic state from rendering so analytical features are not coupled to a specific renderer.

## Performance and Mobile Constraints

* Initial useful map render should be fast on representative phones.
* Pan/zoom and overlay changes should remain responsive with a full standard board and tracked plastic.
* Minimize continuous animation and idle GPU/CPU work to preserve battery.
* Respect reduced motion.
* Support portrait use while allowing landscape for broader inspection.

## Acceptance Criteria

* A useful map can be created from a single known tile and expanded incrementally.
* Unknown positions and unrecorded contents are never treated as empty.
* Tiles use accurate hex placement and adjacency.
* Users can pan, zoom, select, and edit systems comfortably on a phone.
* Planet-trait, resource, influence, and technology-specialty overlays are available.
* Resource/influence heat maps provide legends and handle unknown data honestly.
* System details expose planets, printed values, traits, specialties, attachments, ownership, tokens, and tracked plastic as known.
* Map state persists through the canonical session model in `ti4lookup-fktd`.
* Rendering remains decoupled from semantic geometry and query logic.
* Representative full-map performance and battery behavior are validated before adopting a complex renderer.

## Summary of Changes

Added `src/lib/game/hex.ts` and `tiles.ts` plus the `/map` route, with geometry and semantics kept fully separate from rendering.

`hex.ts` provides axial/cube conversion, true six-neighbour TI adjacency, distance, ring and spiral generation, flat-top pixel projection and inverse, standard three-ring board generation with Mecatol Rex centred, and wormhole-aware adjacency that returns an explicit `adjacent` / `notAdjacent` / `unknown` state. `tiles.ts` provides semantic queries over partial map state — completeness, planets by trait, resource and influence totals, technology specialties, legendary planets, wormholes, anomalies, home systems, frontier tokens, attachments, ownership, plastic, and structures — each returning a `KnownValue` with unknown reasons so a heat-map legend can be honest. Structure queries look in the space area as well as on planets, so Saar space docks are counted, and a separate planets-only query exists for objectives that genuinely require it.

Rendering uses SVG — the least complex option meeting crispness, hit-testing, layering, accessibility and battery constraints, per the spec's guidance against GPU-heavy rendering for novelty. The route supports incremental tile entry from a single known tile, zoom, keyboard-accessible system selection, an in-place detail and edit surface, a completeness indicator, and plain/resources/influence/ownership/structures overlays where unrecorded values render blank rather than as zero.
