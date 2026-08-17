---
# ti4lookup-p2s3
title: Faction unit stacks and technology board alignment
status: completed
type: feature
priority: normal
created_at: 2026-05-26T00:59:17Z
updated_at: 2026-05-26T01:18:14Z
---

Improve the faction overview so it shows all applicable faction units with base stats and upgrade stacks, and fix technology kanban columns so their content starts at the top.\n\n- [ ] Inspect unit and technology data relationships\n- [x] Design a compact faction unit stack model\n- [ ] Implement stack/tier toggle UI in faction overview\n- [ ] Fix technology kanban column vertical alignment\n- [x] Add focused tests\n- [x] Run Svelte validation, check, test, and build\n- [x] Review changes and address findings

## Summary of Changes\n\n- Added faction unit stack pairing from visible unit and unit-upgrade data, preferring faction-specific rows over generic rows.\n- Updated the faction overview middle section to show unit stat cards with a two-tier stack toggle for upgradeable units.\n- Made stack toggles focus the tier that was revealed.\n- Aligned technology kanban columns to the top.\n- Added synthetic and real-catalog tests for unit pairing edge cases.\n\nValidation: Svelte MCP autofixer, npm run check, npm run test, npm run build, and final subagent review all passed.
