---
# ti4lookup-fp0a
title: Browser tests for planet exploration probability reference
status: completed
type: task
priority: normal
created_at: 2026-08-21T19:28:32Z
updated_at: 2026-08-21T19:33:52Z
---

Write client/tests/exploration.test.ts covering the ti4lookup-6tsj spec: CSV-sourced deck composition, published fresh-deck and NRA Distant Suns probabilities, conditional Distant Suns application, component-driven modifier architecture, inherent faction components, faction/component triggers, deck-state tracking, guidance content, and /explore page mount. Loop until green, then run full suites.

## Summary of Changes

Added client/tests/exploration.test.ts (35 tests, Vitest browser mode): CSV-sourced deck composition (all 4 decks mirror exploration.csv name+quantity, 20 cards each, duplicates grouped), fresh-deck odds (45/35/25% fragments, 45% mech-payoff, 60% economy, 15% tech-skip), Distant Suns draw-two via 1 - C(N-K,2)/C(N,2) with exact fractions (71.1/58.9/44.7%, mech-payoff 71.1%, economy 162/190, tech-skip 28.4%), conditional Distant Suns (needs NRA + mech + planet trait), component-driven modifier/trigger architecture (Psychoarchaeology odds-neutral, Scanlink fires from components alone), INHERENT_FACTION_COMPONENTS for faction-only sessions (NRA Distant Suns, Saar Scavenge), Titans/Empyrean/Crown triggers, tracked deck-state with basis reporting + depleted-deck sanity, guidance content, and /explore page mount.

Implementation fix: client/src/lib/game/exploration.ts:111 hazardous recommendation now warns a mech avoids sacrificing infantry (spec acceptance criterion it lacked).

Spec deviation noted: published industrial economy draw-two figure 84.2% contradicts the spec's own formula (1 - C(8,2)/C(20,2) = 162/190 = 85.3%); no integer K yields 84.2% at N=20. Tests assert the formula-exact value.

Full suites: vitest 205 passed / 10 failed (all pre-existing tests/combat-sim.test.ts failures owned by another agent, verified failing identically in isolation); npm run test (node:test) 130/130; svelte-check 16 pre-existing errors in other agents' files, none in exploration files.
