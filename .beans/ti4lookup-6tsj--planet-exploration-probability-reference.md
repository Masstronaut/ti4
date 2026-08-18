---
# ti4lookup-6tsj
title: Planet exploration probability reference
status: completed
type: feature
priority: normal
created_at: 2026-08-17T05:58:58Z
updated_at: 2026-08-18T18:56:00Z
---

# Planet Exploration Probability Feature

## Goal

Add a mobile-first exploration reference that answers, in a few seconds:

1. What kinds of outcomes are in this planet’s exploration deck?
2. What are the odds of the important outcomes?
3. Does bringing a mech matter?
4. If playing **Naaz-Rokha Alliance**, how much does Distant Suns improve the odds?

There are 20 cards each in the Cultural, Hazardous, and Industrial decks. NRA's **Distant Suns** draws 2 cards instead of 1 when exploring a planet containing an NRA mech, then resolves 1 and discards the other.

---

## Primary UI

Show three compact cards:

### 🔵 Cultural

**Vibe:** Relics + permanent planet upgrades

**General:** Infantry is fine. No inherent reason to send a mech.

**NRA:** **Great mech target when relic hunting.** Highest fragment density.

* Relic Fragment: **9/20 — 45%**
* Unit/infantry generation: **6/20 — 30%**
* Attachments: **4/20 — 20%**
* Gamma Wormhole: **1/20 — 5%**

**NRA mech — chance to see at least one:**

* Fragment: **71.1%**
* Unit generation: **52.1%**
* Attachment: **36.8%**
* Gamma Wormhole: **10%**

Full deck composition: 9 Cultural Fragments, 3 Freelancers, 3 Mercenary Outfit, and one each of Dyson Sphere, Paradise World, Tomb of Emphidia, Demilitarized Zone, and Gamma Wormhole.

**Quick guidance:**

> 🦾 NRA: prioritize a mech here when trying to assemble relics.

---

### 🔴 Hazardous

**Vibe:** Mechs turn danger into immediate economy

**General:** **Bring a mech whenever practical.** Nine of the 20 cards give a valuable benefit if a mech is present; otherwise you must remove an infantry to receive that benefit.

* Relic Fragment: **7/20 — 35%**
* Mech/infantry payoff: **9/20 — 45%**

  * +1 Trade Good: 3
  * Ready planet: 3
  * +1 Command Token: 3
* Permanent attachments: **4/20 — 20%**

**NRA mech — chance to see at least one:**

* Fragment: **58.9%**
* Mech-payoff card: **71.1%**
* Attachment: **36.8%**

Full deck: 7 Hazardous Fragments; 3 each of Core Mine, Expedition, and Volatile Fuel Source; one each of Lazax Survivors, Mining World, Rich World, and Warfare Research Facility.

**Quick guidance:**

> 🦾 **Mech strongly preferred for everyone.** For NRA it's doubly good: Distant Suns + no infantry sacrifice.

---

### 🟢 Industrial

**Vibe:** Flexible economy + mech generation + tech skips

**General:** Infantry is fine. **You don't need to bring a mech.** In fact, Local Fabricators can create one for you.

* Relic Fragment: **5/20 — 25%**
* Economy/flexible cards: **12/20 — 60%**

  * Abandoned Warehouses: 4
  * Functioning Base: 4
  * Local Fabricators: 4
* Tech-skip attachments: **3/20 — 15%**
* Local Fabricators specifically: **4/20 — 20%**

**NRA mech — chance to see at least one:**

* Fragment: **44.7%**
* Economy/flexible card: **84.2%**
* Tech skip: **28.4%**
* Local Fabricators: **36.8%**

The three unique attachments provide green, yellow, and blue tech specialties respectively.

**Quick guidance:**

> 👤 Infantry is fine. Good place to bootstrap economy or potentially generate a mech rather than bringing one.

---

## Persistent Cheat Sheet

At the top/bottom of the exploration screen show:

|                          | Cultural 🔵          | Hazardous 🔴                              | Industrial 🟢                   |
| ------------------------ | -------------------- | ----------------------------------------- | ------------------------------- |
| **Main vibe**            | Relics / attachments | Immediate mech value                      | Flexible economy                |
| **Fragment density**     | **45%**              | 35%                                       | 25%                             |
| **Bring mech normally?** | No                   | **Yes**                                   | No                              |
| **NRA mech priority**    | **High for relics**  | **Very high overall**                     | Medium                          |
| **Best reason**          | Fast relics          | TG / CC / refresh without losing infantry | Commodities / mech / tech skips |

### Mental shorthand

> 🔵 **Cultural:** treasure hunting
> 🔴 **Hazardous:** bring a mech
> 🟢 **Industrial:** economic grab bag

For NRA:

> 🔵 **Mech = relic fishing**
> 🔴 **Mech = maximum immediate value**
> 🟢 **Mech = nice, not necessary**

---

## NRA-Specific Mode

When the user's faction is NRA, automatically display a **Distant Suns** column next to normal odds.

Visually emphasize:

**Fragment odds per exploration**

| Deck          | Normal | NRA + mech |
| ------------- | -----: | ---------: |
| 🔵 Cultural   |  45.0% |  **71.1%** |
| 🔴 Hazardous  |  35.0% |  **58.9%** |
| 🟢 Industrial |  25.0% |  **44.7%** |

This should make the most important NRA heuristic immediately obvious:

> **If your goal is relic fragments, put mechs on Cultural planets.**

Hazardous remains an extremely attractive mech destination because the mech improves both **card selection** through Distant Suns and the resolution of Core Mine / Expedition / Volatile Fuel Source.

---

## Probability Model

For a normal exploration:

`P(outcome) = matchingCards / remainingCards`

For NRA Distant Suns, where 2 cards are drawn without replacement:

`P(see ≥1 matching card) = 1 - C(N-K, 2) / C(N, 2)`

Where:

* `N` = cards remaining in deck
* `K` = remaining cards matching the outcome

Important: Distant Suns probabilities represent **the chance that at least one of the two cards offers that outcome**. Categories therefore do not need to sum to 100%, because the two cards can represent different categories.

---

## Deck-State Tracking

### MVP

Assume a fresh deck and show baseline probabilities above.

### Recommended follow-up

Allow the app's game state to track explored/discarded/purged cards.

For each deck maintain:

```ts
type ExplorationDeckState = {
  trait: "cultural" | "hazardous" | "industrial"
  cards: ExplorationCardState[]
}

type ExplorationCardState = {
  id: string
  name: string
  initialCount: number
  remainingCount: number
  tags: ExplorationTag[]
}
```

Example tags:

```ts
type ExplorationTag =
  | "fragment"
  | "attachment"
  | "tech-skip"
  | "commodity"
  | "trade-good"
  | "command-token"
  | "ready-planet"
  | "unit-production"
  | "infantry"
  | "mech"
  | "wormhole"
```

All displayed probabilities should derive from `remainingCount`, allowing the app to become increasingly useful as the deck changes.

---

## Interaction Design

The feature should require **no more than one tap** from the main game screen.

Suggested flow:

**Explore → tap planet color → result**

The result view should lead with:

> **HAZARDOUS 🔴**
> 🦾 Bring a mech
> **35% fragment · 45% mech payoff**

If NRA + mech:

> **HAZARDOUS 🔴 — Distant Suns**
> 🦾 **59% fragment · 71% mech payoff**
> Draw 2 → choose 1

Detailed composition stays collapsed behind **“Deck details”**.

The player should not need to remember that Cultural contains 9 fragments or Hazardous contains 9 mech-sensitive cards; the UI should convert those facts into actionable guidance.

---

## Acceptance Criteria

* Exploration screen contains Cultural, Hazardous and Industrial.
* Each deck has a one-line description of its strategic character.
* Full-deck card counts are represented accurately.
* Normal exploration probabilities are shown.
* NRA + mech probabilities are shown automatically when NRA is active.
* Hazardous prominently warns that a mech avoids infantry sacrifice on its 9 common payoff cards.
* Cultural prominently identifies itself as NRA's highest-probability relic-fragment deck.
* Industrial indicates that bringing a mech is generally unnecessary and Local Fabricators can generate one.
* Probability engine can operate from either full-deck counts or tracked remaining-card counts.
* Common duplicated cards are grouped rather than displayed individually.
* Detailed probability information never obscures the **“what should I do?”** guidance on mobile.

---

## Scope Notes

* **MVP:** Fresh-deck baseline probabilities, three deck cards, actionable guidance, compact details, and automatic NRA/Distant Suns comparison when NRA is active.
* **Follow-up:** Persist and update explored, discarded, or purged cards so probabilities derive from live `remainingCount` values.
* Keep the probability engine compatible with tracked deck state in the MVP even if the MVP UI does not edit that state.

## Faction-Aware Exploration Modifiers

The exploration UI must derive recommendations from the current faction, technologies, units, and other relevant components rather than hardcoding NRA as the only special case.

### Naaz-Rokha Alliance

* If an NRA mech is present, calculate Distant Suns draw-2/choose-1 probabilities.
* Surface Fabrication, Garv & Gunn, Dart & Tai, and Pre-Fab when applicable to the current exploration decision or outcome.
* Preserve the Cultural relic-fragment guidance and Hazardous mech interaction described above.

### Titans of Ul

* When exploring a planet without a sleeper token, prominently remind the player that Terragenesis can place or move a sleeper token there.
* Since Titans begin with Scanlink Drone Network, surface eligible re-exploration when activating systems containing their planets.
* Communicate that exploration has additional strategic value for Titans because it enables sleeper placement.

### Empyrean

* Support the Frontier exploration deck as a first-class deck rather than an obscure fourth deck.
* Account for Empyrean beginning with Dark Energy Tap.
* Surface Frontier exploration opportunities during tactical actions when Dark Energy Tap applies.
* Surface the Empyrean hero interaction that creates and explores frontier tokens en masse when relevant.

### General Component Modifiers

The model must also represent non-faction components that change exploration availability, frequency, or strategic value:

* **Scanlink Drone Network:** Activating a system can re-explore one controlled planet in that system.
* **Dark Energy Tap:** Tactical actions can explore frontier tokens.
* **Crown of Emphidia:** Provides another repeat-planet exploration mechanism.
* **Psychoarchaeology:** Does not alter exploration resolution, but increases the strategic value of Industrial tech-skip attachments; NRA starts with it.

## Modifier and Trigger Architecture

Represent exploration behavior through data attached to relevant components rather than faction-specific conditionals such as `if (faction === "NRA")`.

The domain model should support concepts equivalent to:

```ts
type ExplorationContext = {
  factionId?: string
  trait: "cultural" | "hazardous" | "industrial" | "frontier"
  planetId?: string
  systemId?: string
  hasMech?: boolean
  hasSleeperToken?: boolean
  components: string[]
}

type ExplorationModifier = {
  sourceComponentId: string
  appliesTo: (context: ExplorationContext) => boolean
  modifyProbability?: ExplorationProbabilityEffect
  strategicGuidance?: ExplorationGuidance
}

type ExplorationTrigger = {
  sourceComponentId: string
  timing: "activate-system" | "explore-planet" | "tactical-action" | "component-action"
  appliesTo: (context: ExplorationContext) => boolean
  guidance: ExplorationGuidance
}
```

Exact interfaces may vary, but the design must allow components to contribute `explorationModifiers[]` and `explorationTriggers[]`. Probability changes, extra exploration opportunities, resolution effects, and strategic-value guidance should remain distinct so that a component such as Psychoarchaeology does not incorrectly alter card odds.

## Updated Mental Cheat Sheet

Preserve the quick summary:

> 🔴 **Hazardous:** bring a mech.
> 🟢 **Industrial:** infantry is fine; economic/toolbox deck.
> 🔵 **Cultural:** infantry is fine; fragment/relic deck.
> **NRA + 🔵:** bring a mech when relic fishing.
> **Titans:** exploring itself has extra value because of sleepers.
> **Empyrean:** do not forget the Frontier deck exists.

## Additional Acceptance Criteria

* Recommendations derive from active faction, owned technologies, units, and relevant components.
* NRA behavior is implemented through component-driven modifiers rather than a faction-only conditional.
* Distant Suns probabilities apply only when its actual conditions, including an NRA mech, are satisfied.
* Applicable NRA exploration components are surfaced contextually without overwhelming the primary guidance.
* Titans receive Terragenesis sleeper guidance when exploring an eligible planet.
* Scanlink-enabled re-exploration opportunities are surfaced when a qualifying system is activated.
* Frontier is modeled and displayed as a first-class exploration deck.
* Empyrean receives relevant Dark Energy Tap and hero guidance.
* Crown of Emphidia repeat-exploration opportunities can be represented.
* Psychoarchaeology affects strategic guidance for tech-skip outcomes without changing probability calculations.
* The architecture can add future exploration-affecting factions and components without introducing faction-specific branching throughout the UI or probability engine.
* Faction-aware detail never obscures the immediate mobile recommendation.

## Summary of Changes

Added `src/lib/game/explorationData.ts` and `exploration.ts` plus the `/explore` route.

Deck composition is sourced from `exploration.csv` with semantic tags per card; Cultural, Hazardous and Industrial each total 20 and Frontier is modelled as a first-class fourth deck. The probability engine handles the normal draw and the Naaz-Rokha draw-two-choose-one case via `1 - C(N-K,2)/C(N,2)`, and reproduces the published figures: Cultural 45.0% to 71.1%, Hazardous 35.0% to 58.9%, Industrial 25.0% to 44.7%. It operates from either fresh-deck baselines or tracked remaining counts and reports which it used.

Behaviour is component-driven rather than faction-conditional: modifiers and triggers attach to component ids with predicate `appliesTo`, and probability changes, extra exploration opportunities, and strategic guidance are separate concerns — so Psychoarchaeology changes guidance without changing odds. Distant Suns, Fabrication, Garv & Gunn, Dart & Tai, Pre-Fab, Terragenesis, Scanlink Drone Network, Dark Energy Tap, Crown of Emphidia and Saar's Scavenge are all covered.

Fixed during integration: inherent setup components (faction abilities, always-unlocked agents, mechs, starting technologies) are now implied by `factionId` via `INHERENT_FACTION_COMPONENTS`. Previously a session that recorded only a faction produced no guidance at all, which silently disadvantaged every faction-aware case including NRA's Distant Suns and Saar's Scavenge.

The route leads with the recommendation and headline odds, keeps composition behind "Deck details", and groups duplicated cards.
