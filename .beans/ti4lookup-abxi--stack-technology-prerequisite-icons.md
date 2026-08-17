---
# ti4lookup-abxi
title: Stack technology prerequisite icons
status: completed
type: task
priority: normal
created_at: 2026-05-26T01:53:33Z
updated_at: 2026-05-26T01:57:25Z
---

Update technology card styling so cards with prerequisites show their prerequisite icons vertically stacked in the bottom-left corner.\n\n- [x] Locate technology card layout\n- [x] Implement stacked prerequisite styling\n- [x] Run checks

## Summary of Changes\n\nTechnology cards now render parsed prerequisite color icons as a vertical stack in the lower-left footer area. Technology summary rows now show only the technology color/type, avoiding duplicate prerequisite icons. Footer spacing reserves room for the stack so it does not overlap the card id. Validation passed with Svelte check, tests, and production build.
