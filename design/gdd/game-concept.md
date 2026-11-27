# Game Concept: Dragon Defense — Clarity & Mastery Pass

*Created: 2026-11-25*
*Status: Draft — under review*

> **Scope note**: Dragon Defense is an existing browser game. This document records
> its current concept *and* the coordinated UI + balance improvement plan chosen
> in the brainstorm. It is a living document, not a pitch for a new game.

---

## Elevator Pitch

> It's a browser arcade flight-combat game where you fly vintage warbirds to defend
> a city from dragon raids — refined so the HUD tells you exactly what threatens
> the city, every hit feels readable and earned, and every credit visibly changes
> your next sortie.
>
> 10-second test: "Fly a warbird, shoot dragons before they burn the city, upgrade
> between missions." Passes.

---

## Core Identity

| Aspect | Detail |
| ---- | ---- |
| **Genre** | Arcade flight combat / wave defense |
| **Platform** | Browser (WebGL, React Three Fiber runtime); separate Unity 6.6 prototype |
| **Target Audience** | Mid-core action players, 16–40, short-session PC/browser players (see Player Profile) |
| **Player Count** | Single-player |
| **Session Length** | 10–30 minutes (one to three missions plus hangar time) |
| **Monetization** | None currently |
| **Estimated Scope** | Medium — one coordinated improvement pass over existing systems |
| **Comparable Titles** | Ace Combat 7 (arcade flight feel), Sky Force Reloaded (wave defense + upgrades), Raiden V (readable bullet-hell feedback) |

---

## Core Fantasy

You are the last line of aerial defense. Calm, competent, always one step ahead of
the raid. The fantasy is not raw power — it is *competence under pressure*: reading
the sky, committing to a shot, and knowing the city still stands because of you.

---

## Unique Hook

Like an arcade flight shooter, **AND ALSO** a wave-defense game where the city
itself is the thing you are protecting — and the interface tells you what is about
to go wrong *before* it does. The emotional signature is confidence, not confusion.

---

## Player Experience Analysis (MDA Framework)

### Target Aesthetics (What the player FEELS)

| Aesthetic | Priority | How We Deliver It |
| ---- | ---- | ---- |
| **Sensation** (sensory pleasure) | 1 | Reticle lock tightening, tracer heat colour, explosion bursts, camera shake, audio cues |
| **Fantasy** (make-believe, role-playing) | 2 | Vintage warbirds, three themed fronts, named bosses, defending a living city |
| **Narrative** (drama, story arc) | 3 | Front progression, boss missions at 5/10/15, mission briefs and region identity |
| **Challenge** (obstacle course, mastery) | 4 | Dragon variants, boss phases, gun heat, three difficulties, endless mode |
| **Fellowship** (social connection) | N/A | Single-player; no social systems planned |
| **Discovery** (exploration, secrets) | 5 | 15 distinct map layouts, weather variants, dragon variants, outer skyline |
| **Expression** (self-expression, creativity) | 6 | Five aircraft, per-aircraft upgrade tracks, loadout choice per front |
| **Submission** (relaxation, comfort zone) | N/A | Not a relax/emphasis game; pressure is the point |

### Key Dynamics (Emergent player behaviors)

- Players scan the radar, then triage: which burning rooftop or closing dragon matters most.
- Players lead targets and burst-fire to manage gun heat rather than holding the trigger.
- Players reposition to keep dragons away from the city centre instead of chasing every kill.
- Players compare aircraft and upgrades in the hangar to prepare for the next front.
- Players replay missions to improve ratings and test different loadouts.

### Core Mechanics (Systems we build)

1. **Reticle acquisition + aim assist** — the primary verb; lock quality is the core feedback.
2. **Gun heat and rocket cooldown** — resource rhythm that makes firing a decision.
3. **Dragon raid AI + city damage** — dragons target buildings; fires drain city health.
4. **Priority HUD** — a threat ladder (threat → city → plane) surfacing context only when relevant.
5. **Economy and per-aircraft upgrades** — credits/XP buy visible power changes between sorties.

---

## Player Motivation Profile

### Primary Psychological Needs Served

| Need | How This Game Satisfies It | Strength |
| ---- | ---- | ---- |
| **Autonomy** (freedom, meaningful choice) | Aircraft choice, upgrade allocation, engagement order, difficulty selection | Core |
| **Competence** (mastery, skill growth) | Aim/lead mastery, heat discipline, threat reading, mission ratings | Core |
| **Relatedness** (connection, belonging) | The city as something worth defending; career stats; named bosses as recurring adversaries | Supporting |

### Player Type Appeal (Bartle Taxonomy)

- [x] **Achievers** — campaign completion, mission ratings, unlocks, endless survival records.
- [x] **Explorers** — 15 map layouts, dragon variants, finding efficient engagement patterns.
- [ ] **Socializers** — no social systems; low appeal.
- [x] **Killers/Competitors** — high scores, Ace difficulty, endless leaderboard-style mastery.

### Flow State Design

- **Onboarding curve**: scripted tutorial on missions 1 and 4 teaches free-aim, heat and rockets; analyst feed hints at threats.
- **Difficulty scaling**: three fronts escalate dragon count/speed/health; three global difficulty presets; boss missions punctuate each front.
- **Feedback clarity**: lock ring, heat bar colour, tracer tint, radar pips, analyst messages, fire markers.
- **Recovery from failure**: immediate retry; failure messages name the cause (city burned, airframe lost) so the next attempt teaches.

---

## Core Loop

### Moment-to-Moment (30 seconds)

Acquire a dragon in the reticle. Lead its flight path. Squeeze a short burst, watch
the lock ring tighten, confirm the kill with a tracer hit and burst. Vent the guns
before the next pass. The 30-second loop must be satisfying with no rewards at all —
the shot itself is the payoff.

### Short-Term (5–15 minutes)

A wave of dragons approaches in stages. The player cycles between intercepting,
checking the radar for fires, and timing rockets at armoured targets. Boss missions
add phase changes. "One more wave" psychology comes from the raid counter and the
dragon stream.

### Session-Level (30–120 minutes)

Hangar: pick aircraft, spend credits, read mission brief → fly one to three missions
→ return to hangar with credits/XP → unlock the next aircraft or front. Natural
stopping point: mission completion screen. Hook back: next front, next unlock, next
rating to beat.

### Long-Term Progression

Unlock five warbirds, four upgrade tracks per aircraft, fifteen missions, endless
mode, and mastery of all three difficulties. The game is "done" when the player has
cleared all fronts on Ace and set a personal endless record.

### Retention Hooks

- **Curiosity**: next front, next boss, next map layout.
- **Investment**: save data, unlocked aircraft, upgrade levels, ratings.
- **Social**: none (single-player).
- **Mastery**: ratings, Ace difficulty, a **locally stored** personal endless best (no online leaderboard), and lock-precision skill.

---

## Game Pillars

These five pillars deliberately create tension with each other. That tension is the
point — each one vetoes a different kind of scope creep.

### Pillar 1: Readable Under Pressure

The player can always tell what is threatening the city and what to do next, even
in the busiest dogfight.

*Design test*: if we are debating between adding another HUD element and making an
existing signal clearer, choose clarity.

### Pillar 2: Pressure With Purpose

Threats are announced before they hurt; losing should feel like a misread, never a
cheap shot.

*Design test*: if we are debating between a hidden difficulty multiplier and a
visible telegraph, choose the telegraph.

### Pillar 3: Earned Power

Power must be visibly purchased and mastered, never granted invisibly.

*Design test*: if we are debating between a stat bump and a visible before/after
comparison in the hangar, choose the comparison.

### Pillar 4: Guided, Not Forced

The UI recommends; the player decides. No forced loadouts or scripted engagement order.

*Design test*: if we are debating between a highlighted recommended aircraft and a
locked mandatory one, choose the recommendation.

### Pillar 5: Spectacle That Never Lies

Visual drama is welcome only while it preserves the tactical picture.

*Design test*: if we are debating between a bigger explosion and a readable reticle,
choose the reticle.

### Anti-Pillars (What This Game Is NOT)

- **NOT a flight simulator** — no stalls, fuel management or realistic aerodynamics; they would compromise readable arcade handling (Pillar 1).
- **NOT a loot grind** — no random drops or long material farms; they would compromise earned, legible power (Pillar 3).
- **NOT a wall of text** — no long tutorials or tooltip walls mid-flight; they would compromise readability (Pillar 1).
- **NOT a mobile-first touch UI** — dense keyboard/mouse control is intentional; touch-first layouts would compromise precise reticle aim (core moment).
- **NOT a social/live-service game** — no seasons or multiplayer; they would compromise the self-contained 15-mission campaign.

---

## Inspiration and References

| Reference | What We Take From It | What We Do Differently | Why It Matters |
| ---- | ---- | ---- | ---- |
| Ace Combat 7 | Arcade flight feel, lock-on feedback, cinematic missile cam | Mouse-free reticle aim with lead prediction | Validates that flight can be readable and thrilling |
| Sky Force Reloaded | Wave defense, visible upgrades, mission ratings | 3D flight and a destructible city instead of 2D scrolling | Validates the upgrade-between-sorties loop |
| Raiden V | Dense airborne threats with crystal-clear hit feedback | Threat telegraphing applied to difficulty, not just bullets | Validates "busy but readable" |
| World War II naval aviation briefings | Instrument-panel calm, terse callouts | Pixel-art HUD over a stylised 3D city | Supports the "calm under pressure" tone |

**Non-game inspirations**: fighter cockpit instrument hierarchy, air-traffic control
radar displays, and disaster-response triage — all sources of "one glance, one
decision" information design.

---

## Target Player Profile

| Attribute | Detail |
| ---- | ---- |
| **Age range** | 16–40 |
| **Gaming experience** | Mid-core; comfortable with aim-based action and progression systems |
| **Time availability** | 20–40 minute sessions on weeknights, longer on weekends |
| **Platform preference** | Desktop browser / PC |
| **Current games they play** | Ace Combat, Sky Force, arcade shoot-em-ups |
| **What they're looking for** | Quick, satisfying dogfighting with clear stakes and visible progression |
| **What would turn them away** | Unreadable HUD, unclear failure reasons, grindy unlocks, hidden difficulty |

---

## Technical Considerations

| Consideration | Assessment |
| ---- | ---- |
| **Recommended Engine** | Existing runtime is React 19 + Three.js (R3F); OPENCODE.md pins Unity 6.6 for engine-specialist guidance and a separate C# prototype exists. This pass targets the R3F runtime first, then mirrors visual work into the Unity prototype. |
| **Key Technical Challenges** | HUD hierarchy in React without per-frame re-renders; save-data migration for economy changes; balance tuning validated by pure unit-testable helpers; preserving low-tier performance. |
| **Art Style** | Pixel-art presentation layer over procedural 3D (nearest-filter textures, post-process pixelation/outline/palette). |
| **Art Pipeline Complexity** | Medium — procedural runtime textures and instanced geometry; no external art dependency. |
| **Audio Needs** | Moderate — existing SFX; this pass may add clearer lock and overheat cues. |
| **Networking** | None. |
| **Content Volume** | 15 missions, 5 aircraft, 4 per-aircraft upgrade tracks, 3 difficulties, endless mode. |
| **Procedural Systems** | Per-mission seeded cities, skylines, weather variants, dragon routing. |

---

## Improvement Plan (the chosen "Clarity & Mastery" pass)

Direction: **Calm Cockpit + Honest Difficulty + Pilot's Progression**, combined.
Backbone is UI clarity; balance and economy changes serve the same feeling of
confidence. Core moment to protect: **locking a dragon in the reticle**.

### Phase 1 — Calm Cockpit (HUD)
- Establish a single priority ladder: **threat → city → plane**. High-priority signals are always visible; secondary data (detailed radar legend, analyst chatter, debug) collapses or pulses only when relevant.
- Give the lock ring a distinct, rising-confident state (acquiring → locked → lead solution), with matching audio.
- Make gun heat and rocket readiness legible at a glance without covering the reticle.
- Reduce permanent on-screen text; move tutorials and hints to contextual moments.

### Phase 2 — Honest Difficulty (combat balance)
- Telegraph every damaging event before it lands: dragon breath wind-up, fire spread, boss phase change.
- Smooth the 15-mission curve; audit dragon HP/speed/spawn counts per front for spikes.
- Review gun heat and rocket cooldown so firing rhythm is a decision, not a hold.
- Keep difficulty presets meaningful without hidden multipliers; document the exact modifiers.

### Phase 3 — Pilot's Progression (meta)
- Add before/after stat comparisons in the hangar for aircraft and upgrades.
- Tune credit/XP rewards so each sortie visibly advances the next unlock.
- Give each front a recommended loadout (advisory only — Pillar 4).
- **Save compatibility is mandatory**: all progression changes must migrate or preserve existing saves.

### Phase 4 — Validation
- Unit tests for all pure balance helpers; `npm test` and `npm run build`.
- QA captures across missions and quality tiers; verify no HUD occlusion of the reticle.
- Playtest report comparing before/after clarity and difficulty fairness.

---

### Tuning Knobs & Baseline

Source: `/balance-check` run 2026-11-25. These are the current shipped values and
the proposed targets. **No values have been changed yet.**

| Knob | Current | Proposed target | Rationale |
| ---- | ---- | ---- | ---- |
| Mission 14 `cityHealth` | 10 | 30–35 | A single burning building drains 1.7 HP/s; 10 HP collapses in ~6s |
| Mission 15 `dragonHealth` | 50 (boss HP 823) | 30–35 (~500–580 HP) | Starter-plane TTK drops from ~66s to ~45s while staying epic |
| Mission 9 drake HP | ~174 | ~130 (health 4→3 or 1.6→1.4×) | Smooths the front-2 difficulty spike |
| Gun fire-rate floor | 0.08s (step 0.015) | 0.06s (step 0.01) | Levels 4–5 currently give no fire-rate benefit on 4/5 aircraft |
| Rocket damage | `5 + 2×level` (max 15) | `5 × (1 + 0.3×level)` (max 12.5, scales with upgrades) | Rockets are negligible against bosses; restore relevance |
| Endless coin reward | uncapped per kill | per-run cap or diminishing returns | Prevents infinite credit faucet |
| Dragon HP formula | `health×6 + 24 + id×2 + (health−1)×9 + (id−1)×2` | unchanged baseline | Documented for future tuning |

DPS baseline: Sparrow 12.5 → maxed Tempest 137.5. Full campaign earns ~8,675 credits
on Veteran vs ~41,550 to fully max every aircraft — replay is required by design.

### Acceptance Criteria

**Phase 1 — Calm Cockpit**
- The reticle centre and lock ring are unobstructed by any HUD element at 900×600 and 1280×720, in all three quality tiers.
- Every HUD element has a declared priority tier (threat / city / plane / ambient) and a documented collapse rule.
- Lock states (acquiring → locked → lead) are visually distinct and each has an audio cue.
- Gun heat warning appears only above 70% and lockout is unmistakable.

**Phase 2 — Honest Difficulty**
- Every source of player/city damage has a visible telegraph of at least 0.4s before damage applies — **including fireballs**, not just dragon breath and boss phases.
- No mission has a typical dragon TTK more than 2× the previous mission's at equivalent player power (exception: explicitly signposted bosses).
- Mission 14 cityHealth is ≥30 and losses name the cause.

**Phase 3 — Pilot's Progression**
- Hangar shows before/after values for any purchasable upgrade.
- All 15 missions remain completable with the starter aircraft on Rookie after the balance pass.
- No save from the current build loses coins, XP, unlocks, ratings or upgrades after migration.

**Phase 4 — Validation**
- `npm test` passes with new balance/save-migration tests; `npm run build` passes.
- QA captures across missions 1, 8, 15 and all quality tiers show no page errors and no reticle occlusion.

### Edge Cases
- **Save migration failure / corrupt save**: fall back to a fresh valid profile with a user-visible notice; never crash the hangar.
- **All buildings burning simultaneously**: city drain caps at a documented rate so loss is fast but legible, not instant.
- **All upgrades maxed**: purchase buttons disabled with explicit "MAX" state; no coin sinking.
- **Low quality tier**: HUD priority ladder and telegraphs remain readable without post-processing.
- **Endless long runs**: reward decay prevents runaway credits without punishing normal play.

### Save Migration Strategy
- Current key: `protectCitySave_v1` with no internal schema version. Add `schemaVersion: 2` on first write.
- On load: read version; if absent assume v1, map fields to the new shape with defaults for anything missing; preserve unknown fields.
- Never delete or overwrite player data on a failed migration — keep a backup key and surface an error notice.
- Add round-trip tests: v1 save → migrate → v2 → reload yields identical coins/XP/unlocks/ratings/upgrades.

---

## Risks and Open Questions

### Design Risks

- Aggressive HUD simplification may hide information experienced players rely on.
- Telegraphing too many threats can flatten tension and make combat trivial.
- Economy tuning can accidentally trivialise the campaign or stall progression.

### Technical Risks

- Save migration for per-aircraft upgrades must not corrupt or reset existing progress.
- HUD changes must not add React re-renders inside the animation loop.
- Balance changes must preserve low-tier performance and existing QA harnesses.

### Market Risks

- Browser arcade games compete with free titles; clarity and instant pick-up-and-play are the differentiators.
- No social layer means retention rests entirely on mastery and campaign completion.

### Scope Risks

- "All areas at once" can diffuse effort; phases are ordered so HUD clarity lands first.
- Full balance validation needs multiple playtest passes, not just unit tests.

### Open Questions

- Exactly which HUD elements can collapse without losing safety? Resolve with a playtest of Phase 1.
- What is the acceptable time-to-kill per dragon at each difficulty? `balance-check` has supplied the baseline and outliers; target TTK still needs playtest validation.
- ~~Which save schema version is currently shipped?~~ **Resolved:** `protectCitySave_v1`, no internal version field. Migration strategy documented above.
- ~~Should fireballs also be telegraphed?~~ **Resolved:** yes — Acceptance Criteria Phase 2 requires it.

---

## MVP Definition

**Core hypothesis**: a priority-ladder HUD plus visible threat telegraphs makes players
feel confident and in control without making combat easier.

**Required for MVP**:
1. Priority-ladder HUD with distinct lock/acquire states and unobstructed reticle.
2. Threat telegraphs for dragon breath, fires and boss phase changes.
3. One save-safe balance lever (e.g. lock/heat timing) tuned and unit-tested.
4. Before/after comparison for one upgrade track in the hangar.

**Explicitly NOT in MVP** (defer to later):
- New game modes, cosmetics, or additional aircraft.
- Full rebalance of all 15 missions (Phase 2 completes after MVP feedback).
- Any change that breaks existing saves.

### Scope Tiers (if budget/time shrinks)

| Tier | Content | Features | Timeline |
| ---- | ---- | ---- | ---- |
| **MVP** | HUD priority ladder + one balance lever | Core clarity, lock states, one telegraph, one comparison | ~1 sprint |
| **Vertical Slice** | One complete front (missions 1–5) | Full HUD pass + front balance + hangar comparison | ~2 sprints |
| **Alpha** | All 15 missions | All UI/balance/progression changes, rough polish | ~4 sprints |
| **Full Vision** | Complete campaign + endless | All phases polished and playtested | ~6 sprints |

---

## Next Steps

- [ ] Get concept approval from the `creative-director` agent (pillar refinement).
- [ ] Validate this document with `/design-review design/gdd/game-concept.md`.
- [ ] Decompose the improvement plan into systems with `/map-systems`.
- [ ] Author per-system GDDs with `/design-system` (HUD, combat balance, progression).
- [ ] Run `/balance-check` on the current weapon/economy data before changing values.
- [ ] Prototype the priority HUD with `/prototype [hud-priority-ladder]`.
- [ ] Validate with `/playtest-report` after the prototype.
- [ ] Plan the first implementation sprint with `/sprint-plan new`.
