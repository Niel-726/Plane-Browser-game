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

## 5b. Four-Person Run of Show (12 min)

One person drives, three talk. Never more than one person on the keyboard.

| # | Time | Who | What |
| --- | --- | --- | --- |
| 1 | 0:00–1:30 | **Host** | Pitch + agenda: "one browser, no server, a city to defend." Land the one-liner. |
| 2 | 1:30–3:30 | **Designer** | Core loop slide, then campaign/progression: 15 missions, 5 planes, 9 ranks. |
| 3 | 3:30–5:30 | **Designer** | Mechanics: free aim + lead ring, gun heat, rooftop fires. Point at the HUD while the Pilot idles in the hangar. |
| 4 | 5:30–8:00 | **Pilot** | Live demo script (section 5). Talk while flying: "reticle is free — I'm shooting sideways." |
| 5 | 8:00–10:00 | **Engineer** | Tech stack + architecture: R3F on React 19, Zustand, Vite, 270 unit tests, zero backend. |
| 6 | 10:00–12:00 | **Host** | Close: what shipped, what's next, then hand Q&A to the **Designer** for game questions and the **Engineer** for tech. |

Rules that keep four people from stepping on each other:

- **Rehearse the handoff sentence.** Each speaker ends with a line that names the next one ("…and that's the loop — Sam will show it live").
- **Pilot narrates, doesn't explain.** One short line per action; the Designer covers theory.
- **Engineer owns the fallback.** If the dev server or WebGL fails, they switch to `npm run preview`, then to the architecture slide and the tech deep-dive.
- **Designer owns failure recovery in-game.** If the pilot loses a mission on stage, call it a feature: "that's the city pressure system — fires out-damage dragons."
- **Host owns the clock.** Cut demo length before cutting the tech slide; cut Q&A depth before cutting the close.

Shotgun Q&A split: game/balance → Designer, engine/perf/deploy → Engineer, why/what's-next → Host.

## 5c. Speaking Script (12 min, 4 people)

Read it once out loud, then keep only the lines that sound like you. Bracketed text is
a stage direction, not spoken. Every block ends with a cue to the next speaker.

---

### HOST — 0:00–1:30 · Opener

> "Good morning. This is **Dragon Defense**.
>
> It's a 3D arcade flight shooter that runs entirely in a browser tab. You fly a
> vintage interceptor over a procedurally generated city and shoot down dragon raids
> before they burn it to the ground.
>
> Three things make it worth your next twelve minutes.
>
> One — it's a real flight game, not a tech demo: fifteen missions, five aircraft,
> nine pilot ranks, three difficulty tiers, and an endless mode.
>
> Two — it runs with **no backend at all**. No account, no server, no database. Your
> progress lives in your browser.
>
> Three — every piece of it is built and tested by a small team on a modern web stack,
> and we'll show you the actual game and the actual code.
>
> Here's the plan: Alex covers the design, Sam flies it live, Priya covers the
> engineering, I'll close. Alex — over to you."

---

### DESIGNER (Alex) — 1:30–5:30 · Design and mechanics

**[SLIDE: core loop]**

> "Thanks. Every session starts in the hangar: you pick a front, a mission, an
> aircraft, upgrades and a difficulty — then you sortie.
>
> In flight, the job is simple to state: **kill every dragon wave before city health or
> your airframe hits zero, or the timer runs out**. Win, and you get stars, credits and
> XP. Lose, and you get a retry button. Back in the hangar you spend what you earned.
>
> That loop is intentionally boring. The interesting part is what happens during a
> sortie."

**[SLIDE: campaign fronts]**

> "The campaign is fifteen missions across three themed fronts. Golden Storm is a
> coastal city in thunderstorms. Frozen Sky is an arctic settlement in blizzards.
> Ashen Inferno is volcanic ruins in ash storms. Each front ends in a boss — the
> Ancient Serpent, the Frost Warden, and finally the Dragon King.
>
> On top of that: five aircraft, one starter and four you unlock; four upgrade tracks —
> guns, armor, engine and rockets; and three difficulties that change real numbers, not
> just damage. Ace makes dragons faster, tougher, more frequent, and drains your city
> harder.
>
> Rewards are tuned so replaying can't skip the ladder. First clears pay full credits
> and XP. Replays pay half the credits and a quarter of the XP. The nine pilot ranks
> are a mastery meter, not a grind shortcut."

**[SLIDE: mechanics — lead ring, heat, fires]**

> "Now the three mechanics that make it feel like a game instead of a shooter.
>
> **First, free aim with predictive lead.** The reticle does not drag the plane. The
> plane flies where you point it with keys and mouse movement, and the reticle goes
> wherever your mouse goes — so you can be banking left and shooting right. The gold
> ring is a lead indicator: it solves where the dragon will be by the time the bullet
> arrives, and it locks with hysteresis, so it doesn't flicker on and off at the edge.
>
> **Second, gun heat.** You have a heat bar, not an ammo count. Holding the trigger
> banks heat; letting go vents it. Short bursts out-damage one long hold. It turns the
> trigger into a rhythm instead of a button.
>
> **Third, city pressure.** Dragons don't just attack you — raiders ignite rooftops.
> Each fire ramps up over time. Two raid fires plus scaling and you're losing more
> health per second to the city burning than to the dragons themselves. So target
> priority matters: sometimes the correct play is to break off the dogfight and put out
> a fire.
>
> That's the design. Sam will show it — Sam."

---

### PILOT (Sam) — 5:30–8:00 · Live demo

**[DO: hangar on screen. Do not talk over the launch.]**

> "I'm in the hangar. Front one, mission one, Veteran difficulty — **launch**."

**[DO: click once to take control, start moving the mouse.]**

> "One click and I'm flying. Mouse moves the reticle — watch, the plane isn't turning
> with it. I can aim across my own nose."

**[DO: hold LMB, sweep across a dragon.]**

> "Holding fire. The gold ring is tracking the intercept… and the heat bar is climbing.
> If I hold it, I overheat — so, short bursts."

**[DO: release, let heat drop, fire again.]**

> "There's one down. Now watch the city — that rooftop just caught fire, so I'm
> switching targets."

**[DO: press F for a rocket.]**

> "Rocket on F. Rockets ignore dragon armor, which is where the armored variants matter."

**[DO: press Q or E to evade, then C to change camera briefly.]**

> "Evade on Q and E. Camera cycle on C — and that's the whole loop. Priya will take you
> under the hood."

---

### ENGINEER (Priya) — 8:00–10:00 · Tech stack

**[SLIDE: tech stack table]**

> "Everything you just saw runs client-side in one tab.
>
> The shell is **React 19**. The 3D is **React Three Fiber 9** on top of **Three.js**
> — so the scene graph is React components, and the HUD and the world live in the same
> tree instead of two frameworks bolted together. Postprocessing handles the pixel and
> cinematic effects. **Zustand** holds the game state machine, progression and the save.
> **Vite 6** builds a static bundle. Tailwind 4 styles the UI, and all audio is
> synthesized at runtime with WebAudio — there are zero audio files in the repo."

**[SLIDE: architecture highlights]**

> "Three engineering decisions worth calling out.
>
> **The state machine is small on purpose**: hangar, playing, victory, defeat. Per-frame
> values — position, heat, cooldowns — live in mutable refs, not React state, so we
> don't re-render the UI sixty times a second.
>
> **The scene resets itself instead of remounting.** We learned that one the hard way:
> remounting the R3F graph leaked about a thousand meshes per sortie.
>
> **The pure logic is unit-tested.** Flight math, damage formulas, weapon heat, fire
> drain, routing, save migration — two hundred and seventy tests, and they need no
> browser and no WebGL, so they run in CI in seconds.
>
> Deployment is a static build on Vercel. No secrets, no database, nothing to
> provision. That's the stack — back to the host."

---

### HOST — 10:00–12:00 · Close

> "So: a complete arcade flight game, fifteen missions deep, with progression and an
> endless mode, shipped as a static site that starts in under a second and saves
> locally.
>
> What's next for us is content — more fronts, more dragon variants — because the
> platform cost is already near zero.
>
> We'll take questions. Game and balance questions to Alex, engineering to Priya, and
> I'll take everything else."

---

### If something breaks (say this, don't panic)

- **Dev server dead:** Engineer — "Let me switch to the production build." Then run
  `npm run preview` and continue the Pilot's block.
- **No WebGL:** Engineer — "This machine can't get a WebGL context, so I'll show the
  fallback screen and we'll jump to the architecture slide." Move to section 6/7.
- **Pilot loses the mission:** Pilot — "And that's the city pressure system working
  against me." Designer takes the recovery line, Host advances the clock.

*Timing check: rehearse each block with a stopwatch. If the run exceeds 12 minutes, cut
Designer's campaign paragraph first — never the live demo.*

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

## 10. Game Trailer — Frame by Frame (60 s)

Capture at 1080p/60 from `qa/` Puppeteer scripts or a fullscreen dev build. Every
shot is in-engine — no external art.

| Time | Shot | In-game action | Text overlay | Audio |
| --- | --- | --- | --- | --- |
| 0:00–0:03 | Extreme wide, slow push-in | Golden Storm city at dusk; storm clouds roll in | *"The city has one line of defense."* | Low wind, distant rumble |
| 0:03–0:06 | Low angle, rooftops | Dragon silhouettes cross the sun; first rooftop ignites | — | Wingbeat whoosh, fire crackle |
| 0:06–0:09 | Fast cut, fire close-up | Two rooftops burning, smoke climbing | *"They don't want the city. They want it ash."* | Fire roar rises |
| 0:09–0:11 | Black frame, 0.3 s | — | **DRAGON DEFENSE** (stencil, slam-in) | One sharp drum hit |
| 0:11–0:14 | Hangar, slow orbit | Aircraft carousel, rank pips, upgrade bars ticking | *"5 aircraft. 15 missions. 3 fronts."* | Percussion kicks in |
| 0:14–0:18 | Cockpit/Zoom, mission launch | Click to take control; plane pitches off the runway toward city | *"Take the stick."* | Engine spool-up |
| 0:18–0:22 | Over-shoulder chase | Mouse reticle sweeps sideways while plane banks opposite — free aim shown clearly | *"Free aim. Shoot where you look."* | Gun bursts synced to cut |
| 0:22–0:26 | Reticle close-up | Dragon crosses the gold lead ring, ring tightens, lock, burst; heat bar climbs and vents | *"Lead the target. Mind the heat."* | Heat hiss, lock tone |
| 0:26–0:29 | Side profile | Rooftop fire spikes as dragon passes low; city health bar drops | *"Every second, the city burns."* | Alarm beep |
| 0:29–0:32 | Whip cut | Rocket on F hits an armored drake; explosion | *"When guns fail — rockets."* | Rocket launch, boom |
| 0:32–0:35 | Corkscrew | Q/E evade through a storm of dragon attacks, boost trail | — | Wind shear, fast drums |
| 0:35–0:39 | Front card montage (3×1 s) | Golden Storm lightning → Frozen Sky blizzard → Ashen Inferno ash | *"Three fronts."* | Music lifts |
| 0:39–0:42 | Boss reveal, low angle | Ancient Serpent over coastal city, health bar slams in | *"Ancient Serpent."* | Deep roar |
| 0:42–0:45 | Boss reveal 2 | Frost Warden over arctic blizzard | *"Frost Warden."* | Ice crack, roar |
| 0:45–0:48 | Boss reveal 3, slow-mo | Ash Emperor burst through smoke, then Dragon King title card flash | *"And the Dragon King."* | Big impact, music peaks |
| 0:48–0:51 | Rapid cuts (0.5 s each) | Kill feed: explosion, fire extinguished, city bar holding, Ace difficulty tag | *"Rookie. Veteran. Ace."* | Drum roll |
| 0:51–0:54 | Victory screen | Three stars pop in, credits and XP count up | *"Win. Upgrade. Return."* | Music resolves |
| 0:54–0:57 | Hangar, wide | Rank-up pips fill, new aircraft slides into the bay | *"Nine ranks. One sky."* | Rise |
| 0:57–1:00 | End card, black | Logo centered, small line under it | **DRAGON DEFENSE** / *Play free in your browser.* | Final hit, tail wind |

**Cutting rules**

- Every gameplay cut lands on a drum hit or gunshot — no cut on a quiet frame.
- Keep the lead-ring shot the longest single beat (0:22–0:26); it's the mechanic nobody
  else has.
- Show real HUD only — no mocked UI. The pixel/cinematic postprocessing already sells
  the look.
- Vertical cut (9:16): keep the 0:00–0:09 cold open, the lead-ring shot, one boss
  reveal, and the end card.

---

*Shortcut: numbers here are copied from `README.md` at the time of writing; if
balance changes, regenerate this sheet rather than hand-editing.*
