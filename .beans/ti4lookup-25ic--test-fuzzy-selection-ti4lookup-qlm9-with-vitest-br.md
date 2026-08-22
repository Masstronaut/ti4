---
# ti4lookup-25ic
title: Test fuzzy selection (ti4lookup-qlm9) with vitest browser mode
status: in-progress
type: task
created_at: 2026-08-21T16:08:49Z
updated_at: 2026-08-21T16:08:49Z
---

Write client/tests/fuzzy.test.ts covering: normalization insensitivity, tiered ranking, initials/roman-numeral variants, 2-char usefulness, 4-5 char selection, aliases + secondary context, contextual filtering/ranking via adapters, disabled-expansion filtering/marking, stability across repeated queries, index reuse vs rebuild-per-keystroke, and explicit confirmation semantics (multiAdd if exposed). Run: cd client && npx vitest run tests/fuzzy.test.ts

## Plan
- [ ] Read spec, fuzzy.ts, reference tests
- [ ] Write client/tests/fuzzy.test.ts
- [ ] npx vitest run tests/fuzzy.test.ts green
- [ ] Full suite + node tests regression check
