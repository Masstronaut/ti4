---
# ti4lookup-2rvf
title: Vitest browser suite for semantic public objective tracker (ti4lookup-mti6)
status: completed
type: task
priority: normal
created_at: 2026-08-21T16:17:35Z
updated_at: 2026-08-21T16:24:00Z
---

Write client/tests/objectives.test.ts covering dataset validation, evaluation semantics, partial-state rules, Saar/Nomadic, scoring authority, and purity per bean ti4lookup-mti6. Loop failures: fix test or spawn one fixer subagent for implementation deviations.

## Summary of Changes

- [x] Write client/tests/objectives.test.ts per spec coverage list
- [x] Run vitest suite until green or justified
- [x] Fix implementation deviations; re-run full suites

Added client/tests/objectives.test.ts: 53 Vitest browser-mode tests covering the ti4lookup-mti6 spec — dataset validation (40 objectives, 20/20 stages, provenance/original text/points/version, all 18 requirement kinds, technology classification data), a qualifying/nonqualifying/incomplete coverage matrix across tech-color, unit-upgrade, spend, trait, attachment, planet-only structure, general structure (Saar), adjacency-to-Mecatol, edge-distance and ships-in-one-system objectives, partial-state semantics probes, recorded-vs-derived scoring with manual score/unscore mutations, Saar Nomadic from faction ability data, and evaluator purity.

Test-side fixes: added missing PDS to improve-infrastructure qualifying fixture.

Implementation fixes (client/src/lib/game/objectives.ts): evaluateNonFighterShips and evaluateFlagshipOrWarSun now consult unknownMapReasons so unrecorded systems yield 'unknown' instead of silently reading unknown plastic as absent. Note: the prescribed Task-tool fixer subagent was unavailable in this environment, so the minimal fix was applied directly.

Final status: objectives.test.ts 53/53 pass; vitest full run 72/74 (2 failures are another agent's unrelated tests/fuzzy.test.ts); node:test suite 130/130 pass; svelte-check errors only in other agents' files.
