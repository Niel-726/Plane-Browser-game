# Game State Machine

> **Status**: Approved
> **Author**: user + agents
> **Last Updated**: 2026-11-25
> **Implements Pillar**: Guided, Not Forced; Pressure With Purpose

## Overview

The Game State Machine is the authoritative owner of the game's top-level mode:
`hangar`, `playing`, `victory`, and `defeat`, with `paused` as a sub-state of
`playing`. It decides which systems are active, which inputs are routed, and when
session results — kills, credits, ratings, unlocks — are committed to persistent
storage. The player interacts with it passively: every menu action, mission start,
pause, and outcome moves them through clearly named states. Without it,
start/retry/next-mission flows would be duplicated across UI and gameplay code, and
outcomes could be committed twice or lost entirely.

## Player Fantasy

The player should never wonder "what screen am I on, and what happens if I click
this?" The fantasy is calm control: every transition is intentional, every outcome
is legible, and failure is a clean restart rather than a dead end. Like Hades'
room-to-room flow or a well-designed arcade cabinet, the state machine makes the
meta-game feel frictionless — the player's attention stays on flying. This serves
*Guided, Not Forced* (clear, named states with no hidden modes) and *Pressure With
Purpose* (a defeat screen that names the cause, then offers immediate retry). It is
infrastructure the player loves by never having to think about it.

## Detailed Design

### Core Rules

1. One authoritative enum: `hangar | playing | victory | defeat`.
2. `paused` is a boolean sub-flag valid only in `playing`; it is forced false on
   every *phase* transition, and changed only by the `PAUSE` / `RESUME` actions.
3. Transitions occur only through named actions: `START_MISSION`, `PAUSE`, `RESUME`,
   `VICTORY`, `DEFEAT`, `RETRY`, `NEXT_MISSION`, `GO_HANGAR`.
4. `START_MISSION(mission, endless)` resets session data (kills, runCoins, health,
   timers, cooldowns, camera mode, tutorial flag) and increments `runId`.
5. `VICTORY` and `DEFEAT` are terminal for simulation. Entering either commits
   results exactly once, guarded by `runId` (idempotent).
6. `RETRY` re-enters `playing` with the same mission and a new `runId`; it never
   re-awards a previous run.
7. `NEXT_MISSION` advances to mission `id + 1`; at mission 15 it returns to `hangar`.
8. Downstream systems read phase through a read-only selector; only the state machine
   writes it.

### States and Transitions

| From | Action | To | Side effects |
|---|---|---|---|
| hangar | START_MISSION | playing | Reset session, `runId++`, load tutorial flag |
| playing | PAUSE | playing (paused=true) | Freeze simulation, show pause overlay |
| playing (paused) | RESUME | playing (paused=false) | Resume simulation |
| playing | VICTORY | victory | Commit credits/XP/ratings/unlocks once |
| playing | DEFEAT | defeat | Commit death stat once, no rewards |
| victory / defeat | RETRY | playing | New `runId`, same mission |
| victory | NEXT_MISSION | playing / hangar | Advance mission or exit at 15 |
| victory / defeat | GO_HANGAR | hangar | Preserve persistent data |

### Interactions with Other Systems

- **UI layer**: reads `phase` to render the correct screen; requests transitions only.
- **Input routing**: gameplay input accepted only in `playing` with `paused=false`.
- **Simulation systems** (Dragon AI, City Damage, Camera, Weapons): read `paused` and
  halt updates when true.
- **Save Schema & Migration**: receives a single commit payload on terminal transitions.
- **Economy / Ratings / Unlocks**: receive award commands from the commit payload,
  never from UI.
- **Defeat cause**: City Damage emits a typed reason code (`CITY_DESTROYED` or
  `PLANE_DESTROYED`); the State Machine owns the player-facing string and passes it
  to the defeat UI.

## Formulas

| Formula | Definition |
|---|---|
| `runId' = runId + 1` | On every `START_MISSION` and `RETRY`; uniquely identifies an attempt. |
| `shouldCommit = phase ∈ {victory, defeat} ∧ lastCommittedRunId ≠ runId` | Guards one-time reward/commit. |
| `planeMaxHealth = aircraft.health + armorLevel × 25` | Reset value on mission start *(provisional — owned by Per-Aircraft Upgrade Tracks)*. |
| `showTutorial = mission.id ∈ {1, 4} ∧ tutorialSeen[mission.id] = false` | Loaded on start, marked seen on dismiss. |
| `stars = 3 if cityPct > 0.7 ∧ planePct > 0.4; else 2 if cityPct > 0.4; else 1` | *(provisional — owned by Mission Ratings GDD)*. |
| `victoryBonus = 100 + mission.id × 20` | *(provisional — owned by Economy GDD)*. |
| `unlocked' = max(unlocked, min(15, mission.id + 1))` | Monotonic; never regress. |
| `nextMission = mission.id < 15 ? mission.id + 1 : null` | `null` means `GO_HANGAR` instead. |

`lastCommittedRunId` starts at `0` and is set to `runId` after each successful commit.

Ranges: `cityPct, planePct ∈ [0,1]`; `armorLevel ∈ [0,5]`; `runId` non-decreasing integer.

The three provisional formulas are baselines taken from the current implementation;
they must be confirmed by the Per-Aircraft Upgrade Tracks, Mission Ratings and
Credit/XP Faucets GDDs before implementation.

## Edge Cases

- **Invalid mission id (0, >15, or missing)**: `START_MISSION` is rejected; remain in
  `hangar` with a visible error.
- **Negative health**: all health values clamp to `[0, max]`; defeat triggers at
  exactly 0, never below.
- **Simultaneous VICTORY and DEFEAT in one frame**: `DEFEAT` wins deterministically
  (city/plane destruction takes precedence); the idempotency guard blocks the second
  commit.
- **Pause requested outside `playing`**: ignored (no overlay on victory/defeat/hangar).
- **Retry after victory**: new `runId`; previously committed rewards are not re-awarded.
- **Rapid double-click on start**: second `START_MISSION` rejected because phase is no
  longer `hangar`.
- **Save migration failure**: state machine still boots to `hangar` with a default
  profile and shows a notice; it never blocks play.
- **Tab hidden / focus lost while playing**: auto-pause; resume only on explicit player
  input.
- **Degenerate strategy — reward farming**: repeatedly entering a mission and dying
  yields per-kill credits but no victory bonus; this is accepted as a slow, bounded
  faucet, with endless rewards capped elsewhere.

## Dependencies

**Upstream:** none (foundation).

**Downstream (hard — cannot function without it):**

| System | Data interface | Direction |
|---|---|---|
| Flight Controller & Camera | `phase`, `paused` → gate input/camera updates | read |
| Dragon Raid AI & Routing | `paused` → halt spawn/movement | read |
| City Damage, Fire & Drain | `paused` → halt drain; emits `DEFEAT` at 0 HP | read + emit |
| Difficulty Modifier System | mission context on `START_MISSION` → modifier set | read |
| Credit/XP Faucets & Sinks | commit payload → award credits/XP | receive |
| Mission Ratings & Local Endless Records | `cityPct`, `planePct` on victory → stars/record | receive |
| Save Schema & Migration | commit payload → persist; migrated profile at boot | receive + read |

**Downstream (soft):**
- Quality Tier System — no direct dependency; reads settings from Settings Persistence.
- Settings Persistence — avoids writing mid-session; reads `phase`.

Each downstream GDD must list Game State Machine in its "Depends On" section for
bidirectional consistency.

## Tuning Knobs

| Knob | Default | Safe range | Too low | Too high |
|---|---|---|---|---|
| `autoPauseOnFocusLoss` | true | true/false | Player returns to a wrecked plane | Interrupts brief alt-tabs annoyingly |
| `victoryCommitDelay` | 0.25s | 0–0.5s | Rewards commit before final kill FX | Victory screen feels sluggish |
| `retryTransitionDuration` | 0.2s | 0–0.5s | Jarring instant cut | Feels unresponsive |
| `tutorialMissionIds` | [1, 4] | subset of 1–15 | No onboarding | Tutorial spam |
| `commitRetryAttempts` | 2 | 1–3 | Save failure loses progress | Repeated writes on a corrupt save |

Interactions: `victoryCommitDelay` and `retryTransitionDuration` should sum to < 1s;
a longer delay makes the commit window overlap with the next mission's intro if the
player mashes input.

## Visual/Audio Requirements

- Pause overlay: dim vignette + clear `PAUSED` label in the existing pixel type; no
  new art assets.
- Victory/defeat use distinct colour language (amber/cyan vs red) and hold briefly
  before buttons appear, matching `victoryCommitDelay`.
- Audio: ascending sting on victory, descending on defeat, soft click on pause/resume;
  music does not restart on retry. Reuse existing SFX bus.

## UI Requirements

- Hangar: mission select + start. Victory: rating, credits earned, `NEXT` / `RETRY` /
  `HANGAR`. Defeat: named cause + `RETRY` / `HANGAR`.
- Every transition is keyboard-accessible (Enter/Esc).
- Buttons disabled during the commit delay to prevent double input.

## Acceptance Criteria

- All four states are reachable only through the documented named actions; no other
  state strings exist.
- `START_MISSION` from any non-`hangar` state is rejected in unit tests.
- `runId` increments exactly once per attempt; `shouldCommit` is true exactly once per run.
- Firing both `VICTORY` and `DEFEAT` in one frame awards rewards once.
- `RETRY` does not re-award the previous run; `NEXT_MISSION` advances or exits at
  mission 15.
- `paused` is false after every transition; pause requests outside `playing` are ignored.
- Health values never go negative; defeat fires at exactly 0.
- Losing tab focus while `playing` sets `paused=true`.
- A corrupt/unmigratable save boots to `hangar` with a default profile and a visible
  notice.
- No simulation system updates while `paused` (verified by a frame-counter probe).
- State reads are O(1) with no per-frame allocations beyond existing store selectors.

## Open Questions

- Is `victoryCommitDelay` exposed as a settings option? *(ux-designer, before prototype)*
- Should auto-pause on focus loss be toggleable? *(game-designer, before vertical slice)*
- ~~Who owns the defeat-cause string?~~ **Resolved:** City Damage emits a typed
  reason code; State Machine owns the player-facing string (see Interactions).
- Are endless records written on defeat as well as victory? *(systems-designer, before Alpha)*
