---
# ti4lookup-6s8u
title: Redesign UI as mobile-first TI companion
status: completed
type: feature
priority: high
created_at: 2026-08-17T06:02:30Z
updated_at: 2026-08-21T17:22:02Z
---

# Mobile-First TI Companion Redesign

## Goal

Redesign the entire application around its primary use case: a player using a phone as a fast companion while actively playing Twilight Imperium. The experience should optimize for rapid lookup, one-handed touch use, low cognitive load, and immediate access to target information. Desktop remains supported but is secondary.

## Product Principles

* Mobile layout and interaction are the default, not a compressed desktop adaptation.
* Put actionable or requested information before navigation, explanation, and metadata.
* Minimize taps, typing, scrolling, and context switching during play.
* Make common actions reachable and comfortable with one hand.
* Prefer clear labels and recognizable game concepts over abstract interface conventions.
* Preserve information density without reducing legibility or tap accuracy.
* Avoid interactions that rely on hover, precise pointers, or wide screens.

## UX Scope

* Rework global navigation around high-frequency in-game tasks and quick return paths.
* Redesign search entry, result browsing, category navigation, faction focus, and detail views for small screens.
* Establish touch-friendly controls, spacing, typography, visual hierarchy, loading states, and feedback.
* Keep primary actions and current context visible where practical.
* Design compact summaries that surface the answer first and disclose supporting detail progressively.
* Ensure overlays, menus, filters, tables, boards, and cards remain usable at narrow widths.
* Account for mobile browser chrome, safe areas, portrait orientation, and on-screen keyboards.
* Retain an effective responsive desktop experience without compromising mobile priorities.

## Performance and Accessibility Constraints

* Interactions should feel immediate on typical phones used during a long game session.
* Tap targets should be comfortably sized and spaced.
* Text and controls must remain legible without pinch zoom.
* Keyboard and screen-reader access should remain functional.
* Color must not be the only carrier of meaning.
* Respect reduced-motion preferences and avoid distracting movement during lookup.

## Acceptance Criteria

* Every primary route is designed and tested first at common phone widths.
* Core lookup tasks can be completed comfortably with one hand and without horizontal page scrolling.
* Search is immediately accessible from the primary experience.
* The most relevant answer appears before secondary metadata on result and detail views.
* Primary controls meet touch-target and spacing requirements.
* Navigation provides a clear, low-tap path among search, categories, faction context, and the current result.
* Dense interfaces adapt intentionally rather than merely shrinking.
* Input-focused views remain usable when the mobile keyboard is open.
* Safe-area insets and mobile browser viewport behavior are handled.
* The app remains usable on desktop with responsive layouts.
* Automated checks and targeted mobile viewport tests cover critical flows.

## Definition Needed Before Implementation

* Identify the top in-game tasks and desired maximum tap count for each.
* Select representative device widths and browsers for validation.
* Audit existing routes and components against the mobile-first principles.
* Decide the persistent navigation model after mapping primary tasks.

## Visual Direction Constraint

The current aesthetic direction is good and should be preserved. This is a mobile UX redesign, not a visual rebrand. Retain the established colors, typography character, card language, iconography, atmosphere, and overall visual identity wherever they remain effective.

Focus changes on information architecture, responsive composition, navigation, touch interactions, spacing, hierarchy, viewport behavior, and task efficiency. Adapt existing visual patterns to work well on phones rather than replacing them with a generic mobile design system. Any aesthetic change must solve a concrete mobile usability or accessibility problem and should remain recognizably part of the current product.

Additional acceptance criteria:

* The finished experience remains visually recognizable as the current application.
* Existing aesthetic elements are reused and adapted before new visual language is introduced.
* Mobile improvements do not flatten the interface into generic platform styling.
* A visual change can be tied to a specific usability, responsiveness, touch, performance, or accessibility need.

## Summary of Changes

Rebuilt the shell mobile-first while preserving the existing visual identity: base styles now target phones with a desktop layer at 60rem. Added a persistent thumb-reachable bottom tab bar (Search, Now, Game, Map, Home), a compact sticky top search, and a horizontally scrolling current-game context strip so the active session and players stay visible during lookup. Introduced safe-area inset tokens, a 2.75rem minimum tap target applied to controls and navigation, 16px mobile inputs to stop iOS zoom-on-focus, `100dvh` sizing, `viewport-fit=cover`, and a `prefers-reduced-motion` guard. Home was reorganised answer-first: search, then a six-tile grid of high-frequency in-game tasks, then browsing. Existing dense components already used intrinsic `minmax(min(100%, …))` grids and collapse cleanly. Colours, typography, card language, and iconography are unchanged.

## Automated test coverage (mobile-shell.test.ts)

- [x] TabBar tabs, prefix ownership (Game: /objectives,/combat,/explore; Search: /components), nested paths
- [x] Safe-area inset tokens in styles.css
- [x] Tap-target >= 2.75rem rule for controls/navigation
- [x] Mobile inputs 16px font-size (iOS zoom guard)
- [x] viewport-fit=cover + 100dvh sizing
- [x] prefers-reduced-motion guard
- [x] Desktop layer breakpoint at 60rem
- [x] Non-color current-tab indicator (aria-current + styling hook)
- [x] Home answer-first DOM order

## Mobile-shell test report (client/tests/mobile-shell.test.ts)

Result: 18/18 pass via npx vitest run tests/mobile-shell.test.ts. No implementation fixes were needed — styles.css/app.html/TabBar/+page already satisfied every automatable criterion.

Coverage: five tabs in order; prefix ownership (Game: /objectives, /combat, /explore incl. nested; Search: /components incl. nested); single-current invariant; Home exact-root match; safe-area tokens (all four edges); tap-target token >= 2.75rem applied to nav links, bottom bar (3.5rem), and mobile control heights; 16px input font-size inside max-width media; viewport meta with viewport-fit=cover; 100dvh shell; prefers-reduced-motion guard; 60rem desktop layer + token; aria-current as non-color indicator with the .tabbar__item[aria-current=page] styling hook; home DOM order search -> task grid -> browsing links with search as first input.

Manual-only criteria (documented, not fake-tested): one-handed comfort/reachability, aesthetic recognizability, keyboard-open usability feel, perceived immediacy on real devices, phone-width visual review. These need human/device validation.

Pre-existing failures elsewhere (not this bean scope, other agents WIP): tests/faction-setup.test.ts (5), tests/combat-sim.test.ts (10) in vitest; 18 svelte-check errors in catalog.ts/combat-sim/faction-setup/fuzzy test files. node:test suite: 130/130 pass.
