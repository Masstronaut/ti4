---
# TwilightImperium-hvc5
title: Technology lookup focus and kanban UI
status: completed
type: feature
priority: normal
tags:
    - lookup
    - ui
created_at: 2026-05-24T07:10:45Z
updated_at: 2026-08-18T18:56:00Z
---

Add focused card interaction shared by global search and component lookup pages. Build technology-specific kanban UI by prerequisite count, with selected tech and prerequisite/dependent emphasis behavior. Validate with checks/tests.

## Summary of Changes

Verified complete. The shared focused-card interaction (`FocusPanel.svelte`) is wired into both the global search route and the component lookup route, and `TechnologyBoard.svelte` renders the technology kanban grouped by prerequisite count with selected, prerequisite, dependent and muted emphasis states driven by `technology.ts`.

Remaining sub-items were finished by follow-up beans: column top alignment by `ti4lookup-p2s3` and stacked prerequisite icons by `ti4lookup-abxi`. The kanban columns already use an intrinsic `minmax(min(100%, 15rem), 1fr)` grid, so they collapse to a single readable column on phones under the mobile-first work in `ti4lookup-6s8u` with no horizontal scrolling.

Validation: `npm run check` reports zero errors, all tests pass, and the production build succeeds.
