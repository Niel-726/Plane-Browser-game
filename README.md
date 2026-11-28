# Dragon Defense — Flight Simulator

A browser-based 3D arcade flight-combat game. You pilot a vintage interceptor over a
procedurally generated city and shoot down dragon waves before they burn it to the
ground. There are 15 campaign missions across three themed fronts, five aircraft
(one starter plus four unlockables), four upgrade tracks, three difficulties, and an
endless mode.

Everything runs client-side in the browser. There is no backend, no account system,
and no build-time network access to third-party art — all sound is synthesized at
runtime with WebAudio, and all 3D models ship in the repository.

---

## Quick start (for the next programmer)

### Requirements

| Requirement | Version | Notes |
| --- | --- | --- |
| Node.js | **22.12+** (24 LTS recommended) | `npm test` uses Vitest 5, which refuses Node 18/20. Build works there, tests do not. `.nvmrc` pins 24. |
| npm | 10+ | `npm ci` is the supported install (uses `package-lock.json`). |
| Browser | Chrome / Edge / Firefox with **WebGL 2** | The app probes WebGL at startup and shows a fallback screen if unavailable. |
| Disk | ~1 GB free | The checked-in GLB models total ~150 MB; `node_modules` and `dist` add more. |

### Clone and run

```bash
git clone https://github.com/Niel-726/Plane-Browser-game.git
cd Plane-Browser-game

nvm use          # optional, if you use nvm (.nvmrc = 24)
npm ci           # deterministic install from package-lock.json
npm run dev      # http://localhost:5173 (or the next free port if 5173 is busy)
```

Other scripts:

```bash
npm run build    # production bundle -> dist/
npm run preview  # serve the production bundle locally
npm test         # Vitest, all ~205 unit tests
```

`npm ci` is intentional: the lockfile is committed, so a fresh clone installs the
exact dependency tree that CI/tests were verified against. Do not delete
`package-lock.json`.

---

## What the game actually is

### Core loop

Hangar (select front/mission, aircraft, upgrades, difficulty) → sortie → kill all
dragons before the city health reaches zero or the timer expires → victory screen
(stars, credits, XP, unlocks) → back to hangar. Defeat offers a retry.

A mission is lost if the city is destroyed, your airframe is destroyed, or the timer
runs out. Stars are awarded from remaining city health and airframe health, and feed
mission ratings stored in the save.

### Campaign

| Front | Missions | Theme | Boss (end of front) |
| --- | --- | --- | --- |
| 1 — Golden Storm | 1–5 | coastal city, thunderstorms | Ancient Serpent (M5) |
| 2 — Frozen Sky | 6–10 | arctic settlement, blizzards | Frost Warden (M10) |
| 3 — Ashen Inferno | 11–15 | volcanic ruins, ash storms | Ash Emperor / Dragon King (M15) |

Each mission has its own city layout, weather variant, dragon count/speed/health,
city health, time limit, and reward flavor text. Data lives in
`src/config/missions.js` and `src/config/aircraft.js` — those are the first files to
touch for balance work.

### Progression

- **Credits** — spendable currency from kills and mission bonuses; buys aircraft and upgrades.
- **XP** — non-spendable mastery meter; grants cumulative pilot perks across nine ranks (CADET → PILOT → FLIGHT LEAD → ACE → COMMANDER → LEGEND → SENTINEL → VANGUARD → WARDEN). Perks include credits, rocket reload/damage, gun damage/cooling, airframe HP, city HP, boost regen and fire-drain resistance; ranks above LEGEND are replay/endless goals. The hangar header shows rank tier pips, and the Pilot Record drawer lists all nine ranks with per-rank and cumulative perk summaries.
- **Aircraft** — Sparrow Mk I, Falcon V2, Hawker Hurricane, F4U Corsair, Tempest Mk.II. Each has its own per-aircraft upgrade levels.
- **Upgrades** — Machine Guns, Armor Plating, Engine, Rocket Pods (5 levels each).
- **Difficulties** — Rookie / Veteran / Ace, scaling dragon speed, health, spawn rate, city drain, and rewards.
- **Endless** — unlocked once all 15 missions are completed (rating for every mission); unbounded waves with XP contribution capped so it cannot skip the rank ladder. Clearing the campaign on an older save unlocks it retroactively on next load. Once unlocked, enter it from the header button (`T`), the Endless card at the bottom of the final theater's mission list, or the "Start Endless" button on the M15 victory screen (`T`).

### Controls

**In flight**

| Input | Action |
| --- | --- |
| Mouse | Free-aim reticle (the plane does **not** turn to follow it — you can shoot sideways) |
| Hold LMB | Fire machine guns (watch the heat bar; releasing lets it cool) |
| Hold RMB | Precision aim (slower, zoomed) |
| W / S | Climb / descend (releasing holds altitude) |
| A / D (or ← / →) | Roll |
| ↑ / ↓ or wheel | Throttle |
| Q / E | Evade |
| Shift | Boost (regenerates) |
| F | Sky rockets (unlocks from mission 4) |
| C | Cycle camera view |
| R | Recenter view |
| Esc / P | Pause |
| T | Skip tutorial |
| H | Toggle analyst panel |
| F3 | Toggle debug overlay |

**In the hangar** — ↑/↓ or W/S pick mission, Enter launch, Q/E cycle aircraft,
F cycle difficulty, 1–4 buy upgrades, T start endless (when unlocked).

**On the result screen** — R retry, Enter return to hangar, T start Endless after the final mission (when unlocked).

---

## Repository layout

```
.
├── index.html                 Entry HTML, favicons, web manifest, font preloads
├── vite.config.js             Vite + React + Tailwind config (dev port 5173)
├── package.json / lock        Scripts and the exact dependency tree
├── src/
│   ├── main.jsx               React root
│   ├── App.jsx                App shell, WebGL probe, error boundary, global keys
│   ├── store.js               Zustand state machine, save load/migration, progression
│   ├── index.css              All UI styling (hangar, HUD, pause, responsive rules)
│   ├── config/
│   │   ├── aircraft.js        Aircraft, upgrades, difficulties, regions, bosses, weather
│   │   ├── missions.js        The 15 campaign missions + map layouts
│   │   └── pilotRanks.js      XP rank ladder and passive perks
│   ├── game/
│   │   ├── Scene.jsx          R3F scene root, run reset, wave orchestration
│   │   ├── Plane.jsx          Player flight model, input, weapons, camera
│   │   ├── Dragon.jsx         Enemy aircraft behaviour + model pool
│   │   ├── City.jsx           Procedural city, building collision, damage/fires
│   │   ├── dragonAssets.js    GLB loading gating (hard requirement)
│   │   ├── flightControls.js  Pure, unit-tested pitch/climb helpers
│   │   ├── balance.js         Combat/damage formulas
│   │   ├── weapons.js         Guns, rockets, heat, cooldowns
│   │   ├── audio.js           WebAudio synth SFX (no audio files)
│   │   ├── quality.js         Quality tiers, DPR, tone mapping
│   │   └── ...                Geometry, textures, sky/weather, FX, previews
│   ├── ui/
│   │   ├── Hangar.jsx         Mission select, loadout, upgrades, settings
│   │   ├── HUD.jsx            In-flight telemetry, radar, pause/reticle lab, tutorial
│   │   ├── EndOverlay.jsx     Victory/defeat screen
│   │   └── WebGLFallback.jsx  No-WebGL guidance screen
│   └── __tests__/             23 Vitest suites (pure logic, no WebGL needed)
├── models/                    Five committed GLB models (~150 MB total)
├── public/                    Favicons, app icon, manifest.json
├── design/gdd/                Game design docs (system source of truth)
├── design/quick-specs/        Lightweight specs for small additions/tweaks
├── docs/                      Architecture/ADRs, art notes, Unity engine reference
├── production/                Stage, sprint/artifact notes, launch checklist
├── qa/                        Puppeteer diagnostics, capture scripts, screenshots
├── prototypes/                Throwaway concept prototypes + report
├── UnityCityDestruction/      Separate C# prototype — NOT the runtime game
└── .opencode/                 Agent/skill/rule configuration for the studio workflow
```

---

## Architecture notes

- **Stack:** React 19 + React Three Fiber 9 + Three.js 0.170, Zustand 5 for state,
  Vite 6, Tailwind CSS 4, `@fontsource` fonts, `lucide-react` icons. The hangar
  preview additionally uses PlayCanvas 2 (`PlayCanvasPlanePreview.jsx`).
- **State machine:** `phase` moves between `hangar`, `playing`, `victory`, `defeat`.
  Almost every gameplay value lives in `src/store.js`; `gameRef.js` holds the
  mutable per-frame refs used by the render loop so React does not re-render every frame.
- **Model assets are mandatory.** The procedural dragon was removed; dragon GLBs are
  downloaded and parsed up front and the LAUNCH button is gated on them being ready.
  Do not remove `models/*.glb` or switch them to Git LFS without updating
  `dragonAssets.js` and the hangar gate. Code comments cite ADR-006 / ADR-008, but
  those ADR documents are not currently checked in — the source comments are the
  only record of that decision.
- **Scene lifecycle:** `<Scene />` is deliberately *not* keyed by run id — it resets
  itself via an effect. Keying it remounts the whole R3F graph and leaks ~1k meshes
  per sortie.
- **Tests:** Vitest suites cover pure logic only (balance, flight, routing, save
  migration, quality, weapons, etc.) and need no WebGL/browser. The `qa/*.cjs`
  scripts are separate Puppeteer diagnostics that require a local Chrome and a
  running dev server; they are not part of `npm test`.
- **Debug handles:** `window.__store`, `window.__MISSIONS`, and `window.__r3f` are
  intentionally exposed for QA scripts.

### Save data

Progress is stored in `localStorage` under `protectCitySave_v1` (schema version 2).
`protectCitySave_backup` holds a pre-migration copy, and `ddMuted` stores the mute
preference. Unknown fields are preserved in `extra` during migration. To reset a
save from the browser console:

```js
localStorage.removeItem('protectCitySave_v1')
localStorage.removeItem('protectCitySave_backup')
location.reload()
```

---

## Gotchas before you change things

1. **Node version** — `npm test` requires Node 22.12+. On Node 20 the install and
   build succeed but Vitest exits with an engine error. Use `nvm use`.
2. **`OPENCODE.md` mentions Unity 6.6** as a pinned engine decision for the agent
   workflow. That is *not* what this runtime is: the playable game is the React/R3F
   web app in `src/`. `UnityCityDestruction/` is a separate C# prototype.
3. **Large binaries** — the five GLBs are committed directly (no Git LFS). Cloning
   downloads ~150 MB of models and `qa/` screenshots. Be deliberate before adding
   more large assets or converting to LFS, since existing clones would need migration.
4. **`vite.config.js` sets `preserveSymlinks: true`** for the studio template
   workflow. If you remove it, verify local asset resolution still works.
5. **No license file yet** — confirm with the project owner before redistributing.

---

## Documentation map

| Need | Read |
| --- | --- |
| Game rules and formulas | `design/gdd/systems-index.md`, then the individual GDDs |
| Small-change design records | `design/quick-specs/` (e.g. `endless-unlock-access-2026-11-28.md`, `xp-rank-perk-expansion-2026-11-28.md`) |
| Combat/economy numbers | `design/gdd/credit-xp-faucets-sinks.md`, `gun-heat-firing-rhythm.md` |
| Save compatibility | `design/gdd/save-schema-migration.md` |
| Architecture notes | `docs/architecture/`, `docs/art/` (ADRs are cited in code but not checked in) |
| Engine reference (Unity prototype) | `docs/engine-reference/unity/VERSION.md` |
| Release state | `production/stage.txt`, `production/releases/launch-checklist-2026-11-23.md` |
| Agent workflow conventions | `OPENCODE.md`, `.opencode/docs/` |

### Where to start by task

- **Balance / new mission or aircraft** → `src/config/*`, then `src/game/balance.js`; add/adjust a test in `src/__tests__/`.
- **Flight feel / controls** → `src/game/flightControls.js`, `src/game/Plane.jsx`, `src/game/evadeMotion.js`.
- **Enemies** → `src/game/dragonBehaviour.js`, `dragonFlightRig.js`, `dragonRouting.js`, `Dragon.jsx`.
- **City / damage / fires** → `src/game/City.jsx`, `cityGeometry.js`, `buildingCollision.js`, `fire.js`.
- **HUD / menus** → `src/ui/`, `src/index.css`, `design/gdd/hud-priority-ladder.md`.
- **Persistence / progression** → `src/store.js` and the save-migration GDD/tests.
- **Performance / visuals** → `src/game/quality.js`, `PixelPalette.jsx`, `SkyDome.jsx`, `qa/perf-probe.cjs`.
