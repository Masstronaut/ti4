---
# ti4lookup-ihk9
title: Make the companion app installable and offline-first
status: completed
type: feature
priority: high
created_at: 2026-08-17T06:02:51Z
updated_at: 2026-08-18T18:56:00Z
blocked_by:
    - ti4lookup-6s8u
---

# Installable Offline-First Progressive Web App

## Goal

Turn the TI companion into a progressive web app that is easy to install on a phone and remains fast and useful without network access. Offline operation should improve reliability, responsiveness, and battery-conscious use during long game sessions.

## User Experience

* The app can be added to the home screen on supported mobile browsers.
* Launching from the home screen feels app-like and opens to the intended primary companion experience.
* Core lookup content and navigation work without a network connection after the app has been loaded once.
* Returning visits load quickly from local resources while updates are retrieved safely in the background.
* Offline, update-ready, and refresh-required states are communicated clearly without interrupting active use.
* Installation guidance is offered contextually and can be dismissed; it must not block lookup.

## Technical Scope

* Add a valid web app manifest with application name, short name, theme/background colors, display mode, scope, start URL, and appropriately sized maskable icons.
* Register a service worker through an approach compatible with the current SvelteKit build and deployment target.
* Precache the application shell and static assets required for core routes.
* Cache exploration/catalog CSV data, faction imagery, and other lookup resources needed offline.
* Define explicit cache versioning, activation, invalidation, and update behavior.
* Use cache strategies appropriate to resource type rather than indiscriminately caching every request.
* Avoid caching sensitive or user-specific responses if such data is introduced later.
* Provide a useful offline fallback for uncached navigation or resources.
* Ensure deployment headers and paths allow manifest and service-worker behavior in production.

## Offline Data Expectations

* All static TI reference data included with the deployed app should be available offline after initial installation/load.
* Search, category browsing, faction views, and card details should operate from cached/local data.
* Existing in-app state should survive ordinary offline reloads where relevant.
* A failed network request must not erase a previously working cached dataset.

## Performance and Battery Constraints

* Prefer local reads for stable reference data once cached.
* Avoid frequent polling, redundant downloads, and unnecessary background work.
* Keep the initial install payload observable and intentional.
* Large images and data should be compressed and cached without delaying the first useful interaction unnecessarily.
* Update checks should be lightweight and should not repeatedly redownload unchanged resources.

## Acceptance Criteria

* Installability audits pass on supported production browsers.
* The installed app has correct icons, name, theme, launch URL, and standalone presentation.
* After one successful online load, critical lookup flows work in airplane mode.
* A direct offline reload of previously visited core routes succeeds.
* Static reference data and required images are available offline.
* Service-worker updates do not strand users on mixed or broken asset versions.
* Users receive a concise update prompt when activation requires a reload.
* Offline and installation UI remains unobtrusive and touch-friendly.
* Automated tests cover manifest configuration and core caching behavior where practical.
* Manual validation covers installation and offline use on representative iOS and Android browsers.
* Production deployment is verified because local development behavior alone is insufficient for service workers.

## Dependency and Definition Notes

* Coordinate app name, icons, theme, start route, and installation prompts with the mobile-first redesign in `ti4lookup-6s8u`.
* Before implementation, confirm the production hosting adapter and research the current recommended SvelteKit PWA/service-worker integration.
* Define which routes constitute the minimum offline app shell and whether all bundled images are precached or cached on first use.

## Summary of Changes

Added an installable, offline-first PWA. Generated a maskable icon set (192/512, plus 20% safe-zone maskable variants) locally from the existing favicon, added `manifest.webmanifest` with name, theme/background colours, standalone display, scope, start URL and app shortcuts, and wired manifest plus Apple meta into `app.html`.

`src/service-worker.ts` uses cache strategies per resource type rather than caching indiscriminately: cache-first for immutable build output, stale-while-revalidate for CSVs and images, network-first with cache fallback for navigations, and an `/offline` fallback route. The install payload is deliberate — app shell and every reference CSV are precached, while the ~80 faction images are cached on first use. Caches are versioned and stale versions dropped on activate. A failed network request never evicts a working dataset. `src/lib/pwa.svelte.ts` surfaces offline, update-ready, and install-available state; `PwaBanner.svelte` presents it unobtrusively with a dismissible install hint and a SKIP_WAITING reload prompt.
