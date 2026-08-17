---
# ti4lookup-mti6
title: Add semantic public objective tracker
status: draft
type: feature
priority: normal
created_at: 2026-08-17T07:27:29Z
updated_at: 2026-08-17T07:27:29Z
blocked_by:
    - ti4lookup-co62
---

# Semantic Public Objective Tracker

## Goal

Track all revealed public objectives as structured requirements and explain each player's known progress using the current partial session and map state. The feature should answer what counts, what is already satisfied, what remains, and which recorded systems/components are relevant without claiming certainty when game data is incomplete.

## Objective Knowledge Model

Represent every supported public objective with deterministic requirement semantics rather than title/text matching. Requirements must compose concepts such as:

* Technology colors and counts.
* Unit-upgrade technologies.
* Number and distribution of technologies.
* Resources, influence, and combined spend values.
* Planets by trait, specialty, attachment, location, or ownership.
* Systems adjacent to Mecatol Rex, home systems, anomalies, or other landmarks.
* Structures, ships, unit types, command tokens, trade goods, and other countable state.
* Control, presence, adjacency, distance, and distribution constraints.
* Attachments for objectives such as Discover Lost Outposts.
* Structure placements for objectives such as Improve Infrastructure.
* Unit-upgrade classification for objectives such as Develop Weaponry.

Each evaluation should return a structured result such as satisfied, not satisfied, or unknown/insufficient data, plus evidence and remaining requirements.

## Player Progress

For each participating player, show as available:

* Objectives already recorded as scored.
* Objectives currently satisfied by known state.
* Objectives not yet satisfied and concise remaining distance.
* Objectives whose status cannot be determined because required state is missing.
* Evidence satisfying each requirement, such as the exact technologies of a color or qualifying planets/systems.

Recorded scoring is authoritative historical state and must remain distinct from inferred current eligibility, since a player can later lose eligibility after scoring.

## Objective Detail Experience

An objective detail view should provide:

* Original objective text, stage, points, expansion/source, and version.
* Plain-language structured interpretation.
* Per-player status.
* Satisfying components and remaining requirements.
* A map overlay highlighting relevant known systems, planets, structures, or adjacency.
* Explicit missing-data prompts that can be filled quickly in context.

Example: a technology-color objective lists each qualifying owned technology and the count still needed. A system-control objective highlights known qualifying systems and marks the result uncertain where ownership is not recorded.

## Partial-State Semantics

* Never treat unknown technology, ownership, plastic, attachment, or structure state as absent.
* Distinguish definitely satisfied, definitely unsatisfied from complete-enough data, and indeterminate.
* Explain which missing facts prevent a conclusion.
* Permit manually marking an objective scored even when the app cannot derive it.
* Avoid strategic route recommendations; report eligibility and relevant facts.

## Dataset and Architecture

* Build a complete structured dataset for all public objectives in enabled rulesets.
* Use reusable predicates and evidence collectors rather than custom UI logic per card.
* Version objective definitions and preserve original rules text/provenance.
* Integrate with canonical technology classifications, planet/tile data, map geometry, attachments, structures, and session player state.
* Keep evaluators pure and deterministic for testing.

## Acceptance Criteria

* Every public objective in supported rulesets has a structured, validated definition.
* Revealed objectives and each player's scored objectives can be tracked.
* Evaluation reports satisfied, unsatisfied, or unknown with evidence.
* Technology objectives identify exactly which recorded technologies qualify, including color and unit-upgrade semantics.
* Planet-attachment and structure objectives consume attachment and structure state.
* Geographic objectives identify and highlight relevant known map systems using real hex adjacency/distance.
* Per-player views distinguish previously scored from currently eligible.
* Missing state is surfaced as a concise optional input, not silently interpreted.
* Manual scoring remains possible regardless of inferred eligibility.
* Objective queries run locally and update immediately after related session edits.
* Tests cover each objective with qualifying, nonqualifying, and incomplete-state fixtures.
