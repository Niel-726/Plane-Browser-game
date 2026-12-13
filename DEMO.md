# Dragon Defense — Demo Presentation

> **One-line pitch:** a browser arcade flight shooter where you free-aim a vintage
> warbird to defend a procedural city from dragon raids across 15 missions, five
> aircraft and three difficulty tiers — all client-side, no backend.

**Live demo:** `npm run dev` → http://localhost:5173

---

## 1. The Game (30 s)

You are a pilot defending a city from waves of dragons. Dragons burn rooftops;
you shoot them down before the city health or your airframe hits zero.

- 15 campaign missions across three themed fronts, plus an endless mode
- 5 aircraft (1 starter, 4 unlockables), each with its own upgrade levels
- 4 upgrade tracks, 9 pilot ranks, 3 difficulties
- Everything runs in the browser: no account, no server, progress in `localStorage`

## 2. Core Loop (slide)

```
Hangar (front / mission / aircraft / upgrades / difficulty)
      ↓
Sortie → destroy all dragon waves
      ↓
Victory (stars, credits, XP, unlocks)  ·  or Defeat → retry
      ↓
Back to hangar, spend rewards
```

A mission is lost if the city is destroyed, your airframe is destroyed, or the
timer runs out.

## 3. Campaign & Progression (slide)

| Front | Missions | Theme | Boss |
| --- | --- | --- | --- |
| Golden Storm | 1–5 | coastal city, thunderstorms | Ancient Serpent |
| Frozen Sky | 6–10 | arctic settlement, blizzards | Frost Warden |
| Ashen Inferno | 11–15 | volcanic ruins, ash storms | Ash Emperor / Dragon King |

- **Credits** — spendable: aircraft and upgrades
- **XP** — mastery meter, nine ranks from CADET to WARDEN, unlock passive perks
- **Upgrades** — Machine Guns, Armor Plating, Engine, Rocket Pods (5 levels each)
- **Replays** — first clears pay full credits/XP; replays pay 50% / 25%
- **Endless** — unlocks after all 15 missions are rated; waves never stop

## 4. Mechanics Deep-Dive (talking points)

Pick 3 for a short demo; the rest as Q&A backup.

**Free aim + predictive lead.** The reticle and firing ray share one damped point.
The plane does not chase the crosshair — you can shoot sideways. The lead ring
solves a ballistic intercept and locks with hysteresis (24 px acquire / 34 px release).
Mouse moves the reticle; W/S climb/descend; A/D roll; wheel throttle.

**Gun heat.** Capacity 100, re-arm at 40. Holding LMB banks heat; releasing vents it.
Bursts beat holding the trigger.

**Dragon AI.** Cruise / hunt / raid / break / stagger states; dodges lasers and
your plane; avoids buildings; armored variants halve gun damage — rockets bypass it.

**City pressure.** Raiders ignite rooftops; fires ramp to 1.7 HP/s each, capped at
two raid fires and 4.5 HP/s before difficulty scaling. Letting fires burn is
usually deadlier than dragon HP.

**Rockets & evasion.** F launches sky rockets (1.45× hit radius, full damage vs
armored targets); Q/E evade; Shift boosts; C cycles cameras.

**Difficulty scaling.**

| Difficulty | Dragon speed / HP | Spawn interval | City drain | Hit radius |
| --- | --- | --- | --- | --- |
| Rookie | 0.7× / 0.8× | 1.6× slower | 0.5× | 1.6× |
| Veteran | 1.0× / 1.0× | 1.0× | 1.0× | 1.0× |
| Ace | 1.3× / 1.3× | 0.8× | 1.4× | 0.7× |

## 5. Live Demo Script (60 s)

1. Hangar — show fronts, aircraft, upgrades, pilot rank.
2. Launch M1 on Veteran; click once to take control; move the mouse — reticle is free.
3. Hold LMB — gold lead ring tightens, gun heat climbs toward overheat.
4. Press F for a rocket, Q/E to evade, C to cycle cameras, Esc to open the reticle lab.
5. Win screen — stars, credits, XP; return to hangar and spend them.

## 6. Tech Stack (slide)

| Layer | Technology | Version | Role |
| --- | --- | --- | --- |
| Runtime | React / React DOM | 19 | UI shell, hangar, HUD, overlays |
| 3D | React Three Fiber | 9 | Render loop and scene graph |
| 3D | Three.js | 0.170 | Meshes, cameras, vectors, raycasting |
| 3D | drei / postprocessing | 10.7 / 6.39 | Billboards, clouds, pixel/cinematic FX |
| 3D | PlayCanvas | 2.23 | Hangar aircraft preview only |
| State | Zustand | 5 | Game state machine, progression, save |
| Build | Vite | 6 | Dev server and static production bundle |
| Styling | Tailwind CSS | 4 | Utility UI styling |
| Fonts / icons | @fontsource, lucide-react | current | Bundled fonts and UI icons |
| Tests | Vitest | 5 | 270 pure-logic unit tests, no WebGL |
| QA | puppeteer-core | 25 | Optional browser diagnostics |
| Audio | WebAudio | — | All SFX synthesized at runtime, no files |
| Assets | GLB models | — | 5 checked-in plane/dragon models |
| Hosting | Vercel | — | Static SPA deploy from `dist/` |

Node 22.12+ (24 LTS pinned in `.nvmrc`). No server, no database, no analytics
endpoint — progress lives in browser `localStorage`.

## 7. Architecture Highlights (slide)

- **State machine:** `hangar → playing → victory | defeat` in Zustand (`src/store.js`);
  per-frame values live in mutable refs (`gameRef.js`) so React does not re-render
  every frame.
- **Scene lifecycle:** the R3F `<Scene />` resets itself via effect instead of being
  keyed — keying it remounts ~1k meshes and leaks memory per sortie.
- **Pure logic is unit-tested:** flight, balance, weapons, fire, routing, save
  migration and quality tiers run in Vitest without a browser.
- **Predictive lead** lives in one system (`src/systems/LeadIndicatorSystem.js`) and
  is shared by the reticle and the bullet ray.
- **Assets:** GLB dragons are mandatory and gated at load; the LAUNCH button waits
  for them.

## 8. Demo Checklist

- [ ] `npm ci` done, `npm test` green, `npm run build` succeeds
- [ ] Dev server running, browser zoom at 100%, fullscreen
- [ ] WebGL 2 available (the app probes at startup and shows a fallback otherwise)
- [ ] Save state decided: fresh save (show onboarding) or progressed save (show unlocks)
- [ ] Mute/unmute known (`ddMuted` in localStorage)
- [ ] Backup plan: `npm run preview` on the built bundle if dev server misbehaves

## 9. Q&A Backup

- **Why no backend?** Single-player progression is small; `localStorage` keeps it
  free, fast and offline-friendly. Save schema is versioned with migration.
- **Why React Three Fiber?** UI and 3D in one tree; Zustand bridges them without a
  second framework.
- **Is it heavy?** ~150 MB of committed GLB models, static bundle otherwise; quality
  tiers and DPR scaling in `src/game/quality.js`.
- **Balance access:** all mission/aircraft numbers are data in `src/config/`.
- **Engine note:** `UnityCityDestruction/` is a separate prototype, not the runtime.

---

*Shortcut: numbers here are copied from `README.md` at the time of writing; if
balance changes, regenerate this sheet rather than hand-editing.*
