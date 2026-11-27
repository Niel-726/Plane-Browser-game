# Target Acquisition & Reticle Lock

> **Status**: Approved
> **Author**: user + agents
> **Last Updated**: 2026-11-25
> **Implements Pillar**: Readable Under Pressure; Spectacle That Never Lies

## Overview

The Target Acquisition & Reticle Lock system turns mouse-free pointer aiming into a
readable, skill-rewarding loop. It evaluates which dragon lies near the reticle ray,
rejects candidates hidden behind buildings, computes a lead solution from bullet
travel time, and exposes discrete lock states to the HUD and audio. It also owns the
hard lock required to fire rockets. Without it, shots either never connect or
auto-aim removes the skill of leading a moving target.

## Player Fantasy

The reticle becomes an extension of the pilot's intent. Acquiring a dragon feels like
settling a gunsight onto a target: the ring tightens, the lead pip slides into place,
and the shot becomes inevitable. The player should feel skilled, not assisted — the
system communicates *where to aim* without aiming for them. This serves *Readable
Under Pressure* (one clear signal for the current target) and *Spectacle That Never
Lies* (dramatic lock feedback never hides the target or the city).

## Detailed Design

### Core Rules

1. Two distinct locks: **gun assist** (soft — drives HUD/audio only; guns always fire
   along the pointer ray) and **rocket lock** (hard — a rocket cannot fire without it).
2. Candidate evaluation: unproject the pointer to a world ray; for each alive dragon,
   compute along-ray distance (10–700 m) and lateral distance from the ray.
3. Reject any candidate whose line from camera to dragon intersects a building
   (`firstBuildingHitT` with 0.4 m padding).
4. Gun assist radius: `8 × scale × max(1, along/180) × gunRadius`; rocket lock radius:
   `26 × scale × (rocketLock/0.25) × max(1, along/220)`.
5. Select the eligible candidate with the smallest lateral distance. Ties resolve to
   the lowest dragon id (deterministic).
6. Lead solution: predict the dragon's position at bullet travel time `along / 280`
   (laser speed) using its current velocity, and render a lead pip.
7. Lock states use hysteresis: enter at the radius, exit at `1.25 × radius` to stop
   flicker on target edges.
8. If the target becomes occluded or out of range, drop to `acquiring`, then `idle`
   after 0.25 s. Precedence when rules overlap: occlusion/range validity first,
   then hysteresis (exit radius), then the 0.1 s `acquiring` settle.
9. Audio cues fire only on state transitions, never per frame.

### States and Transitions

| State | Meaning | Exit condition |
|---|---|---|
| `idle` | No eligible candidate | Candidate within enter radius → `acquiring` |
| `acquiring` | Candidate found, settling | Stable for 0.1 s → `locked`; candidate lost → `idle` |
| `locked` | Valid target inside inner radius | Lateral distance > exit radius → `acquiring` |
| `lead` | Locked + lead pip computed | Target lost → `acquiring`; lead invalid → `locked` |
| `lost` | Brief dropout (<0.25 s) | Target returns → `lead`; timeout → `idle` |

### Interactions with Other Systems

- **Flight Controller & Camera**: supplies camera position/orientation and pointer ray.
- **Dragon Raid AI & Routing**: read-only dragon position, heading, speed, scale,
  variant, and velocity if exposed. This system requires either `velocity` or
  (`heading` × `speed`) to compute the lead solution — the contract must be fixed
  before either GDD is implemented.
- **City Damage / occlusion**: supplies building hit test for line-of-sight.
- **Difficulty Modifier System**: supplies `gunRadius` and `rocketLock` multipliers.
- **Scene weapons**: gun fire uses the pointer ray only; rocket fire consumes the hard lock.
- **HUD Priority Ladder**: reads lock state and lead-pip position for reticle rendering.
- **Audio Feedback Cues**: plays lock-acquire and lock-lost stings on transitions.

## Formulas

- `tBullet = along / LASER_SPEED` where `LASER_SPEED = 280 m/s`
- `leadPos = dragon.pos + velocity × tBullet`, where `velocity = dragon.velocity` if
  Dragon AI exposes it, otherwise `dragon.heading × dragon.speed` (the required
  interface is documented in Dependencies).
- `gunEnterRadius = 8 × scale × max(1, along/180) × gunRadius`
- `rocketEnterRadius = 26 × scale × (rocketLock/0.25) × max(1, along/220)`
- `exitRadius = 1.25 × enterRadius` (hysteresis)
- `valid = 10 < along < 700 ∧ lateral ≤ enterRadius ∧ !occluded` (strict distance bounds)
- `dragonHitRadius = (isBoss ? 6.8 : 5.6) × scale × gunRadius × (isRocket ? 1.45 : 1)`
  *(from balance.js — collision, distinct from acquisition)*

## Edge Cases

- **Multiple dragons at equal lateral distance**: lowest id wins (deterministic).
- **Dragon behind a building**: excluded by occlusion test; lock drops to `lost`.
- **Dragon exactly at 700 m or 10 m**: excluded (strict `≤`/`≥` bounds).
- **Stationary dragon (zero velocity)**: lead pip equals dragon position.
- **Pointer outside canvas or game paused**: no evaluation; lock state frozen.
- **Boss with large scale**: larger acquisition radius by design (scale multiplier).
- **Rocket on cooldown**: lock may still be shown, but rocket fire is rejected by cooldown.
- **Fast crossing target**: hysteresis prevents state flicker; 0.25 s dropout forgiveness.
- **Lead pip beyond a building**: pip is a guidance marker only; projectiles still
  collide with buildings first.

## Dependencies

**Upstream (hard):** Flight Controller & Camera, Dragon Raid AI & Routing, City
Damage/Fire/Drain (occlusion), Difficulty Modifier System.

**Downstream (hard):** HUD Priority Ladder, Rocket & Special Weapons, Audio Feedback
Cues. Each must list this system in its "Depends On" section.

## Tuning Knobs

| Knob | Default | Safe range | Extremes |
|---|---|---|---|
| `gunAssistBase` | 8 m | 4–14 m | Low feels unfair; high becomes auto-aim |
| `rocketLockBase` | 26 m | 14–40 m | Low makes rockets unusable; high trivialises lock |
| `distanceScaleNear` | 180 m | 120–260 m | Low inflates far-target radius |
| `distanceScaleRocket` | 220 m | 160–300 m | Low inflates far-target lock |
| `hysteresisFactor` | 1.25 | 1.0–1.5 | 1.0 flickers; 1.5 feels sticky |
| `dropGraceSeconds` | 0.25 s | 0–0.5 s | 0 flickers on edges; 0.5 feels laggy |
| `LASER_SPEED` | 280 m/s | 240–360 m/s | Changes both ballistics and lead solution |

## Visual/Audio Requirements

- Lock ring must be visually distinct per state: `acquiring` (dashed, neutral),
  `locked` (solid, cyan), `lead` (solid with offset pip, amber).
- Lead pip drawn on the reticle layer, never behind the HUD priority overlay.
- Audio: short tick on `acquiring → locked`, soft click on lock loss; no continuous tone.
- All lock visuals must render in every quality tier (they are pixel-UI, not post-FX).

## UI Requirements

- Reticle centre remains unobstructed in all states.
- Lock ring and lead pip scale with HUD scale settings but never cover the target.
- A locked target is also marked by a small bracket on the radar (optional at low tier).

## Acceptance Criteria

- A dragon inside the gun assist radius and not occluded produces `locked` within
  0.1 s.
- A dragon behind a building never produces a lock.
- Guns fire along the pointer ray even when a lock is active (assist is non-snapping).
- Rockets cannot fire without a valid hard lock.
- Ties resolve deterministically to the lowest dragon id in 100 randomized trials.
- Hysteresis eliminates state flicker when a target hovers on the radius boundary.
- Lead pip position matches `dragon.pos + velocity × (along/280)` within 0.5 m.
- Lock states render and audio cues fire in all three quality tiers with no page errors.
- No per-frame audio triggers or HUD re-renders attributable to lock evaluation.

## Open Questions

- Should the lead pip be shown to Rookie players by default, or unlocked by skill?
  *(game-designer)*
- Should gun assist snap bullets slightly toward the target, or remain purely
  indicative? Current design: **purely indicative**. *(game-designer)*
- Should lock-ring colour be customisable for colour-blind players?
  *(accessibility-specialist)*
- Does the radar bracket belong to this system or the HUD Priority Ladder?
  *(ux-designer)*
