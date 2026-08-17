---
# ti4lookup-vops
title: Restore faction cards data
status: completed
type: task
priority: normal
created_at: 2026-08-17T05:46:30Z
updated_at: 2026-08-17T05:46:42Z
---

Restore the upstream faction card catalog that was removed during snapshot reconciliation.

- [x] Restore `client/public/faction_cards.csv`
- [x] Run tests
- [x] Commit the restoration and record completion

## Summary of Changes

Restored `client/public/faction_cards.csv` from `upstream/main`. All 24 tests pass.
