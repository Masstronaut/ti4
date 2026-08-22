---
# ti4lookup-qwic
title: Build vitest browser-mode test suite for PR beans
status: completed
type: task
priority: normal
created_at: 2026-08-21T15:47:25Z
updated_at: 2026-08-22T03:20:00Z
---

## Plan

- [x] Phase 1: Set up vitest + vitest browser mode, verify with a basic smoke test, commit (commit b76b42d)
- [x] Phase 2: Per-bean test suites (1 subagent each):
  - [x] ti4lookup-6s8u mobile-first UI shell
  - [x] ti4lookup-qlm9 fuzzy selection
  - [x] ti4lookup-fktd session persistence
  - [x] ti4lookup-co62 hex map geometry/semantics
  - [x] ti4lookup-mti6 objective tracker
  - [x] ti4lookup-ze2g reminders
  - [x] ti4lookup-zvga faction setup
  - [x] ti4lookup-hvu6 combat simulation
  - [x] ti4lookup-ihk9 PWA manifest/SW
  - [x] ti4lookup-6tsj exploration probabilities
  - [x] TwilightImperium-hvc5 tech kanban

## Outcome

All 11 suites complete: 13 files / 322 vitest browser-mode tests passing, node suite 130/130, svelte-check 0 errors 0 warnings. Final three: combat-sim fixed to 34/34 (casualty policy rewritten as tiered value-preserving policy, war sun multi-dice profile fallback, side-level `assumptions` added to CombatSideInput); hex-map suite written (31 tests: geometry, tiles partial-map semantics, /map route); reminders verified with fixes landed unverified now proven, plus four real bugs found and fixed by the new suite (Ground Combat missing GROUND_COMBAT_WON window, 20 effects unreachable from launcher scenarios, contradictory availability text, non-reactive undo stack) — 32 tests.
