---
# ti4lookup-e84l
title: Test faction setup data and reference views (vitest browser)
status: completed
type: task
priority: normal
created_at: 2026-08-21T16:34:07Z
updated_at: 2026-08-21T19:18:01Z
---

Write client/tests/faction-setup.test.ts per spec ti4lookup-zvga using Vitest 4 browser mode: catalog-wide validation, structural setup choices, fleet/home-system parsing, roster pairing and property-driven placement, session view separation, page mount, representative snapshots.

## Summary of Changes

Finished client/tests/faction-setup.test.ts to 24/24 passing (was 5 failed / 19 passed).

Test-vs-implementation resolutions:
- Test fixes: fleet threshold lowered 5→4 for Muaat's printed four-entry start; sol/titans exempted from the standalone faction-tech assertion (their unique techs are all unit upgrades); repaired misplaced ?. chain that called textContent on the chai Assertion object.
- Implementation fixes in src/lib/game/factionSetup.ts: placement/mobileStructure now derive solely from the base unit card's printed rules instead of folding in upgrade text; buildFactionReference dedupes reprinted components by name via VERSION_RANK so errata'd abilities list once (newest printing wins).

Verification: npx vitest run tests/faction-setup.test.ts 24/24; full npx vitest run 152 passed with only tests/combat-sim.test.ts failing (10, pre-existing, another agent's file — confirmed identical via git stash); npm run test node suite 130/130; npm run check has zero errors in factionSetup.ts or this test file (remaining 10 are catalog.ts and other agents' test files).
