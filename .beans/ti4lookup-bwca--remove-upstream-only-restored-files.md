---
# ti4lookup-bwca
title: Remove upstream-only restored files
status: completed
type: bug
priority: normal
created_at: 2026-08-17T05:43:18Z
updated_at: 2026-08-17T05:44:48Z
---

Make the current repository tree exactly reflect the pre-history local snapshot while retaining upstream commit ancestry.

- [x] Identify tracked files absent from the saved local snapshot
- [x] Delete only those upstream-restored files
- [x] Verify the tracked project tree matches the snapshot
- [x] Run tests and commit the correction
- [x] Record completion summary

## Summary of Changes

Removed 22 legacy upstream files absent from the pre-history local snapshot, including the React application sources, generated Vite config files, old HTML entry point, and `faction_cards.csv`. Compared the resulting project filesystem directly against an extracted copy of the original snapshot, excluding only Beans metadata and ignored/generated directories. All 24 tests pass, `npm run check` reports zero diagnostics, and `npm run build` succeeds.
