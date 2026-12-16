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
npm test         # Vitest, all 290 unit tests across 32 suites
```

`npm ci` is intentional: the lockfile is committed, so a fresh clone installs the
exact dependency tree that CI/tests were verified against. Do not delete
`package-lock.json`.

---

## Presentation-ready overview

**One-line pitch:** a browser arcade flight shooter where you free-aim a vintage
warbird to defend a procedural city from dragon raids across 15 missions, five
aircraft and three difficulty tiers. Everything runs client-side — no backend,
no accounts, no third-party asset downloads at runtime.

**60-second demo script**

1. `npm run dev`, open `http://localhost:5173` — the hangar shows fronts, aircraft, upgrades and pilot rank.
2. Launch M1 on Veteran. Click once to take control; move the mouse — the reticle is free, the plane does not chase it.
3. Hold LMB — the gold lead ring predicts the intercept, the lock tightens, and gun heat banks toward overheat.
4. Press F for a rocket (locks a dragon, or douses the burning rooftop under the reticle), Q/E to evade, C to cycle cameras, Esc to open the reticle lab and settings.
5. Victory screen shows stars, par time, accuracy and your longest clean run; return to the hangar to spend the credits.

**Talking points:** predictive lead + aim assist, heat-cycled bursts that cool
with airspeed, dragons that commit to swoop runs and ignite rooftops that drain
city health, nine pilot ranks, per-aircraft upgrades, three themed fronts with
unique maps/weather, and an endless mode whose waves rotate one behaviour knob
every 8 spawns.

---

## Tech stack

| Layer | Technology | Version | Role |
| --- | --- | --- | --- |
| Runtime | React / React DOM | 19 | UI shell, hangar, HUD, overlays |
| 3D | React Three Fiber | 9 | Render loop and scene graph |
| 3D | Three.js | 0.170 | Meshes, cameras, vectors, raycasting |
| 3D | drei / postprocessing | 10.7 / 6.39 | Billboards, clouds, pixel/cinematic FX |
| 3D | PlayCanvas | 2.23 | Hangar aircraft preview only |
| State | Zustand | 5 | Game state machine, progression, localStorage save |
| Build | Vite | 6 | Dev server and production bundle (`dist/`) |
| Styling | Tailwind CSS | 4 | Utility UI styling via `@tailwindcss/vite` |
| Fonts / icons | `@fontsource`, lucide-react | current | Bundled fonts and UI icons |
| Tests | Vitest | 5 | 290 pure-logic unit tests, no WebGL required |
| QA | puppeteer-core | 25 | Optional browser diagnostics under `qa/` |
| Assets | GLB models, WebAudio | — | Five checked-in dragon/plane models; all SFX synthesized at runtime |

Node 22.12+ (24 LTS recommended, pinned in `.nvmrc`). No server, no database,
no analytics endpoint — progress lives in `localStorage`.

---

## What the game actually is

### Core loop

Hangar (select front/mission, aircraft, upgrades, difficulty) → sortie → kill all
dragons before the city health reaches zero → victory screen
(stars, credits, XP, unlocks) → back to hangar. Defeat offers a retry.

A mission is lost only when the city or your airframe is destroyed (there is no
fail clock). Stars are awarded from remaining city health, airframe health and
beating the mission's advertised par time (`timeLimit`), and feed mission ratings
stored in the save.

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

### Combat systems at a glance

- **Free aim + predictive lead.** The crosshair and the firing ray share one damped NDC point. `LeadIndicatorSystem.js` solves a ballistic intercept (laser speed 280 m/s), draws a lead ring, and applies hysteresis (24 px acquire / 34 px release) plus a 2° bullet nudge while locked.
- **Gun heat.** Capacity 100, re-arm at 40. Holding the trigger banks heat; releasing (or overheating) vents it. Bursts beat holding LMB.
- **Dragon AI.** Cruise / hunt / raid / break / stagger states, laser and plane dodges, building avoidance, separation, and per-variant armor (drakes halve gun damage; rockets bypass it). Hits cause a short wing-beat stagger rather than a speed burst.
- **City pressure.** Raiders ignite rooftops. Each fire ramps to 1.7 HP/s, capped at two simultaneous raid-started fires and 4.5 HP/s before difficulty scaling; letting fires burn is usually deadlier than dragon HP.
- **Rockets.** F-key sky rockets with cooldown, a 1.45× hit radius bonus, and full damage against armored/targets that resist guns.
- **Rewards.** First clears pay full credits and XP; replays pay 50% credits and 25% XP, so replaying cannot shortcut the rank ladder. The 200-coin boss bounty belongs only to the M15 Dragon King.

| Difficulty | Dragon speed / HP | Spawn interval | City drain | Hit radius |
| --- | --- | --- | --- | --- |
| Rookie | 0.7× / 0.8× | 1.6× (slower) | 0.5× | 1.6× |
| Veteran | 1.0× / 1.0× | 1.0× | 1.0× | 1.0× |
| Ace | 1.3× / 1.3× | 0.8× | 1.4× | 0.7× |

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
│   │   ├── aimSmoothing.js    Damped pointer NDC shared by reticle + bullets
│   │   ├── combatZone.js      Pure arena grace / warning rules
│   │   ├── fire.js            Pure rooftop-fire drain rules
│   │   └── ...                Geometry, textures, sky/weather, FX, previews
│   ├── systems/
│   │   └── LeadIndicatorSystem.js  Intercept solver, lock hysteresis, magnetism
│   ├── ui/
│   │   ├── Hangar.jsx         Mission select, loadout, upgrades, settings
│   │   ├── HUD.jsx            In-flight telemetry, radar, pause/reticle lab, tutorial
│   │   ├── LeadIndicatorOverlay.jsx  Canvas lead rings / lock styling
│   │   ├── EndOverlay.jsx     Victory/defeat screen
│   │   └── WebGLFallback.jsx  No-WebGL guidance screen
│   └── __tests__/             32 Vitest suites (pure logic, no WebGL needed)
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

## Deploy

Production hosting is **Vercel**. `.vercelignore` keeps QA/design/prototype folders
and all `*.md` files out of the upload; Vite emits a static SPA in `dist/` with a
root base path, so no rewrite rules are needed. No secrets or backend are required.

**Git-driven deploy (recommended)**

1. `npm ci && npm test && npm run build` — gate on green tests and a clean build.
2. `git add -A && git commit -m "..." && git push origin main`.
3. Vercel rebuilds `main` automatically and publishes the deployment.

**Manual CLI deploy**

1. `npm run build`
2. `vercel --prod` (requires `vercel login`; plain `vercel` gives a preview URL).
3. Open the printed URL and smoke-test: hangar loads, M1 launches, dragons spawn, HUD reticle responds.

**Deploy checklist**

- [ ] `npm test` passes (290 tests) and `npm run build` succeeds locally.
- [ ] `models/*.glb` are present — the build copies them to `dist/assets` and the launch button waits for them.
- [ ] Save data is per-browser `localStorage`; no migration server or account system to configure.
- [ ] Hard-reload once after deploy if a cached bundle is served.

---

## Documentation map

| Need | Read |
| --- | --- |
| Game rules and formulas | `design/gdd/systems-index.md`, then the individual GDDs |
| Small-change design records | `design/quick-specs/` (e.g. `endless-unlock-access-2026-11-28.md`, `endless-map-choice-2026-11-29.md`, `xp-rank-perk-expansion-2026-11-28.md`) |
| Combat/economy numbers | `design/gdd/credit-xp-faucets-sinks.md`, `gun-heat-firing-rhythm.md`, `finale-boss-balance.md` |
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
- **HUD / menus** → `src/ui/`, `src/index.css`, `src/systems/LeadIndicatorSystem.js`, `design/gdd/hud-priority-ladder.md`, `design/gdd/hud-radar-sensor.md`, `design/gdd/predictive-lead-indicator.md`.
- **Persistence / progression** → `src/store.js` and the save-migration GDD/tests.
- **Performance / visuals** → `src/game/quality.js`, `PixelPalette.jsx`, `SkyDome.jsx`, `qa/perf-probe.cjs`.
