# AGENTS.md — Instructions for Codex

This repo is being built from a single spec file: **`3d-earth-simulator-project-plan.md`**.
Read that file in full before writing any code — it contains the complete architecture,
every module's working code, exact asset URLs, and data-prep scripts. This file tells you
*how* to execute that spec: order of operations, environment setup, and what "done" means
at each stage.

---

## Project summary

A client-side, no-backend 3D Earth simulator (Three.js + vanilla JS) with:
- Real-time Earth rotation, live satellite tracking, live weather, a global starfield,
  a first-person sky-map mode, and tap-to-info on satellites/stars.
- Zero paid dependencies — every API and asset is free (see spec Section 2).

## Setup

```bash
npm init -y
npm install --save-dev serve   # any static file server works; no build step is required
```

No bundler is required — the spec uses native ES module `<script type="module">` imports
and an `importmap` for Three.js (see spec Section 6). Do not introduce Webpack/Vite/etc.
unless something in the spec's boilerplate fails to load as-is in a modern browser.

## Build order — follow this exactly, in this sequence

Work through the spec's **Section 11 checklist** top to bottom. Do not skip ahead to later
modules before earlier ones are verified working — later modules (SkyMapEngine,
InteractionEngine) depend on earlier ones (StarEngine, SatelliteEngine) exposing the data
shapes the spec's code assumes (e.g. `starEngine.starsData`, `satEngine.satellites`).

1. Scaffold the file tree exactly as in spec Section 3.
2. Copy `index.html` / `style.css` boilerplate from spec Sections 6–7 verbatim.
3. Run the two data-prep scripts in spec Section 10 (`prepare-stars.js`,
   `prepare-constellations.js`). **Run these for real — do not fabricate or hand-write
   placeholder star/constellation data.** If `prepare-constellations.js` fails because the
   upstream d3-celestial JSON shape has changed, inspect the actual fetched JSON structure
   yourself and adjust the mapping logic — the script comments explain exactly what output
   shape is required downstream.
4. Download and convert the Earth textures using the exact URLs and commands in spec
   Section 2. Verify each file actually downloaded (non-zero byte size, correct image
   dimensions) before moving on — a silently-failed `curl` (e.g. HTML error page saved as
   `.jpg`) will cause a blank/broken globe with a hard-to-diagnose error.
5. Implement each `core/*.js` module by copying the spec's code for that module verbatim,
   then adjust only if a runtime error surfaces (see "When the spec's code doesn't run"
   below).
6. Wire up `main.js` from spec Section 8.
7. Implement `InteractionEngine.js` (spec Section 5.9) last, since it depends on
   `satEngine`, `starEngine`, and `skyMap` all already exposing the fields it queries.

## Verification checklist (run after each phase, not just at the end)

- [ ] Phase 1: Globe renders, is textured, and visibly rotates over real time (compare the
      lit hemisphere to actual UTC time — the sunlit side should roughly match daylight
      hours for that longitude).
- [ ] Phase 2: At least one satellite marker's position roughly matches a live third-party
      tracker (e.g. search "ISS current location" and sanity-check lat/lon).
- [ ] Phase 3: Background starfield renders without dropping frame rate below ~30fps.
- [ ] Phase 4: Weather fetch returns real data for a test lat/lon (log to console and
      confirm plausible temperature/cloud values).
- [ ] Phase 5: Switching to Sky Map mode with a known lat/lon (e.g. 0,0) shows a plausible
      set of visible stars for the current UTC time, with the horizon-crossing behavior
      (stars appear/disappear as you'd expect if you nudge the lat/lon).
- [ ] Phase 6: Tapping a satellite marker and a star each opens an info card with
      non-empty, correct-looking data. Tapping empty space closes the card.
- [ ] No console errors on load or during normal interaction (mode switching, clicking
      controls) in a fresh browser session with an empty cache.
- [ ] App degrades gracefully (per spec Section 9) if you simulate a network failure —
      e.g. throttle network in devtools and confirm the app doesn't crash, just hides or
      skips the affected layer.

## When the spec's code doesn't run as-is

The spec is thorough but was written by hand, not compiled/tested. If something errors:

1. **First check for typos/import path mismatches** — these are the most likely issue,
   not a wrong approach.
2. **For `astronomy-engine` calls** — the spec notes its API was verified against the
   official reference at the time of writing, but pin the exact version
   (`astronomy-engine@2.1.19`) named in Section 2 rather than `@latest`, since APIs can
   change between versions.
3. **For `satellite.js` calls** — same principle; pin `@5.0.0` as specified.
4. Do not silently change the architecture (e.g. switching to a bundler, changing the
   file structure, replacing a named free API with a different one) without a comment
   explaining why the spec's original approach didn't work.

## Code style

- Match the spec's existing style: ES modules, `class`-based engines, no TypeScript, no
  framework (no React/Vue) — this is intentionally plain Three.js + DOM.
- Keep each `core/*.js` file focused on one concern, as the spec's module boundaries
  define. Don't merge modules together for convenience.
- Comment any deviation from the spec's given code inline, with a one-line reason.

## Definition of done

All items in the Verification checklist above pass, `npm run serve` (or equivalent static
server) launches the app with no build step, and both Globe View and Sky Map View are
fully interactive with tap-to-info working in both modes.
