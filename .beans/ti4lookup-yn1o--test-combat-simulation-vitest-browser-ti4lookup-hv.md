---
# ti4lookup-yn1o
title: Test combat simulation (vitest browser) - ti4lookup-hvu6
status: in-progress
type: task
created_at: 2026-08-21T17:14:07Z
updated_at: 2026-08-21T17:14:07Z
---

Write client/tests/combat-sim.test.ts covering the ti4lookup-hvu6 spec: seed reproducibility, analytic validation (destroyer/fighter mirrors), space+ground round resolution, multi-dice/modifiers/rerolls, Jol-Nar Fragile, Sustain Damage + casualty-policy ordering fixtures, results shape (probabilities/rounds/survivors/MoE/seed/applied), warnings for unsupported effects, cancellation + progress callbacks, input immutability (deep-frozen session), automatic faction units/upgrades. Loop to green, then run full vitest suite + npm run test.
