---
# ti4lookup-781c
title: Test session persistence (ti4lookup-fktd) with vitest browser mode
status: completed
type: task
priority: normal
created_at: 2026-08-21T16:50:47Z
updated_at: 2026-08-21T19:42:28Z
---

Write client/tests/session-persistence.test.ts covering the ti4lookup-fktd spec: partial-by-design state, incremental entry, restart persistence over real localStorage, torn-write recovery/quarantine, multiple named sessions + export/import, v1->v2 migration, immutable mutations + event log + bounded undo, catalog-id-only sessions.

## Summary of Changes

Wrote client/tests/session-persistence.test.ts (18 browser-mode tests over real localStorage in headless chromium) covering: partial-by-design state (undefined ≠ zero/none/false, tile known/unknown/empty tri-state, complete/partial tech knowledge, unknown planet control), incremental entry (roster → map → tech → plastic, incl. Saar Floating Factory in the space area and damage/removal), restart persistence into a fresh store instance, torn-index rebuild, quarantine-not-delete corruption recovery, multiple named sessions with export/import round-trip, v1→v2 migration of a representative legacy session plus failed-migration fallback, immutable mutations with timestamped event log, bounded one-step undo, and catalog-ids-only serialization.

Implementation fix (spec deviation found): client/src/lib/session/mutations.ts:78 clone() threw DataCloneError because SessionStore.mutate passes the Svelte $state proxy into applyMutation and structuredClone cannot clone proxies — every in-app mutation via sessionStore.mutate would crash. Added a JSON fallback when structuredClone rejects the input. Verified the 10 combat-sim.test.ts failures are pre-existing and unrelated (reproduced with the fix reverted).
