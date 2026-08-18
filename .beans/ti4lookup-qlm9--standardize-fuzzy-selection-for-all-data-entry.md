---
# ti4lookup-qlm9
title: Standardize fuzzy selection for all data entry
status: completed
type: feature
priority: high
created_at: 2026-08-17T07:27:53Z
updated_at: 2026-08-18T18:56:00Z
blocked_by:
    - ti4lookup-6s8u
---

# Universal Fuzzy Selection

## Goal

Any interaction that asks the user to identify a known TI component should use a fast fuzzy finder instead of requiring exact spelling, long scrolling lists, or free-form text. Component names are difficult to remember and type; useful candidates should appear after roughly two characters and a selection should usually take only the first 4–5 remembered characters.

## Applicable Inputs

Use the shared fuzzy-selection pattern for factions, players, technologies, units, systems/tiles, planets, objectives, action cards, relics, leaders, components, scenarios, and any future catalog-backed field. Free-form text remains appropriate only when the value is genuinely user-authored.

## Matching Behavior

* Search canonical names, aliases, common abbreviations, IDs/tile numbers, faction associations, and relevant category terms.
* Be insensitive to case, punctuation, apostrophe style, spacing, and diacritics where practical.
* Prioritize exact prefixes, word prefixes, aliases, and strong subsequence matches before weaker fuzzy results.
* Use context to rank candidates, such as enabled expansion, selected faction, player ownership, expected component type, or current scenario.
* Keep results stable enough that repeated entry builds muscle memory.
* Never silently accept an ambiguous fuzzy match; require a tap/keyboard confirmation.

## Mobile Interaction

* Focus opens a small, touch-friendly candidate list without navigating away.
* Show useful initial/recent/contextual suggestions before typing.
* Display enough secondary context to distinguish similarly named items, such as faction, type, color, or tile number.
* Support one-handed selection and remain usable above the mobile keyboard.
* Preserve the user's place after multi-add workflows so several technologies or units can be entered quickly.
* Provide clear no-result and recovery states.

## Architecture and Performance

* Build one reusable selector/search primitive and shared normalization/ranking utilities rather than independent implementations.
* Allow per-catalog adapters for labels, aliases, secondary text, filters, and ranking boosts.
* Run locally with no network request.
* Dataset indexing should be reusable and avoid rebuilding on each keystroke.
* Results should update effectively instantaneously for current catalog sizes after approximately two characters.
* Support keyboard navigation and accessible combobox semantics in addition to touch.

## Acceptance Criteria

* Every catalog-backed text entry uses the shared fuzzy selector or documents a concrete exception.
* Useful results commonly appear after two characters and intended items are normally selectable using 4–5 remembered characters.
* Prefix, alias, abbreviation, punctuation-insensitive, and subsequence matching are covered by tests.
* Contextually impossible or disabled-expansion results are filtered or clearly marked.
* Similar names include distinguishing metadata.
* Candidate selection is comfortable with the mobile keyboard open.
* Multi-add workflows do not repeatedly force users through deep navigation.
* Search runs locally and meets an interaction-latency target established on representative phones.
* The component is keyboard and screen-reader accessible.

## Summary of Changes

Added one shared fuzzy-selection primitive (`src/lib/fuzzy.ts`) and one accessible combobox (`src/lib/ui/FuzzySelect.svelte`) used by every catalog-backed input.

Ranking is tiered — exact, label prefix, word prefix, initials, term prefix, substring, then fzf subsequence — so a strong hit always outranks a weak one and repeated entry builds muscle memory. Normalisation is insensitive to case, punctuation, apostrophe style (`Ragh's` = `Raghs` = `Ragh\u2019s`), diacritics, and spacing, and the index derives initials and roman-numeral variants so `ff2` and `ffii` both find Floating Factory II. Per-catalog adapters supply labels, aliases, secondary text, filters, and context ranking boosts; the index is built once and never rebuilt per keystroke. Selection always requires explicit confirmation, `multiAdd` preserves focus for fast multi-entry, and the combobox supports keyboard navigation with `aria-activedescendant`.

13 tests cover prefix, alias, abbreviation, punctuation-insensitive, and subsequence matching, two-character usefulness, 4-5 character selection, contextual filtering and ranking, and stability.
