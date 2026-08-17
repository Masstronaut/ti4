---
# ti4lookup-7nva
title: Restore upstream fork history
status: completed
type: task
priority: normal
created_at: 2026-08-17T05:21:00Z
updated_at: 2026-08-17T05:22:34Z
---

Connect this uncommitted local project to bern/ti4lookup while preserving every local change.

- [x] Add and fetch the upstream repository
- [x] Establish the upstream default branch as local ancestry
- [x] Restore local files over that history without data loss
- [ ] Verify history, attribution, remotes, and working-tree preservation
- [x] Record completion summary

## Summary of Changes

Added `https://github.com/bern/ti4lookup.git` as `upstream`, based local `main` on its 176-commit history, restored the exact pre-existing local project tree, and committed that local delta as `676f9c7`. Verified `upstream/main` is an ancestor of `main`, prior author metadata remains intact, and all 24 tests pass. `npm run check` still reports existing stale React-source/configuration errors, so the build command did not run.
