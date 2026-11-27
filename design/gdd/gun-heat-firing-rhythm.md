# Gun Heat & Firing Rhythm

> **Status**: Approved
> **Author**: user + agents
> **Last Updated**: 2026-11-25
> **Implements Pillar**: Pressure With Purpose; Earned Power

## Overview

The Gun Heat & Firing Rhythm system replaces "hold the trigger forever" with a
burst/vent decision. Heat banks while the trigger is held, stops cooling during fire,
and forces a lockout at 100% until the bank vents to 40%. It is the pacing layer of
the 30-second combat loop and the reason firing a decision rather than a default.

## Player Fantasy

Trigger discipline feels like skill. A short burst lands the kill; a long one cooks
the guns and leaves the pilot defenceless. The player reads the heat bar at a glance,
feels the tracer colour shift from white-hot to angry red, and times the vent with the
next target. This serves *Pressure With Purpose* (resources are visible and finite)
and *Earned Power* (upgrades meaningfully improve sustained fire).

## Detailed Design

### Core Rules

1. Capacity 100; each twin-gun volley adds `volleyHeat × (1 − level × 0.05)`, floored
   at 2.8.
2. Cooling is 30/s while not firing, +3 per gun level.
3. A held trigger does not cool; a locked bank cools even while held, so holding
   through a vent cannot chain-lock.
4. Lockout at 100; re-arm at 40.
5. Tracer colour interpolates from cool (white/amber) to hot (red/orange) with heat.
6. Heat is pure and renderer-free (`weapons.js`) so it is unit-testable.

### States and Transitions

| State | Entry | Exit |
|---|---|---|
| `ready` | heat < 70, not locked | warning at ≥70, fire at 100 |
| `warning` | heat ≥70 | back to ready if heat <70; lockout at 100 |
| `locked` | heat = 100 | heat ≤40 → ready |

### Interactions with Other Systems

- **Scene weapons**: reads `canFire` and applies heat per volley.
- **HUD Priority Ladder**: reads `gunHeatState()` for bar, warning and lockout.
- **Audio**: lockout and vent-complete cues are transition-only.
- **Per-Aircraft Upgrades**: supplies gun level.

## Formulas

- `gunHeatPerVolley(l) = max(2.8, 4.2 × (1 − 0.05l))`
- `gunCoolRate(l) = 30 + 3l`
- `addGunHeat(h, l) = min(100, max(0,h) + gunHeatPerVolley(l))`
- `coolGunHeat(h, dt, {triggerHeld, locked, coolRate})` = held && !locked ? h :
  `max(0, h − coolRate×dt)`
- `gunHeatState(h, locked) = { percent: round(h), warning: h≥70, overheated:
  locked || h≥100 }`

## Edge Cases

- Negative dt or NaN → `0`.
- Heat above 100 clamped; below 0 clamped.
- Level >5 clamped to 5; level <0 clamped to 0.
- Locked while trigger released: still vents, re-arms at 40.
- Pause: no cooling while paused.

## Dependencies

**Upstream:** Per-Aircraft Upgrade Tracks (gun level).

**Downstream:** HUD Priority Ladder, Audio Feedback Cues, Scene weapons.

## Tuning Knobs

| Knob | Default | Range | Extremes |
|---|---|---|---|
| `capacity` | 100 | fixed | — |
| `volleyHeat` | 4.2 | 3–6 | Low = no pressure; high = unusable |
| `minVolleyHeat` | 2.8 | 2–4 | High negates upgrades |
| `coolPerSecond` | 30 | 20–45 | Low punishes; high trivialises |
| `warningAt` | 70 | 50–85 | Low nags; high surprises |
| `rearmAt` | 40 | 20–60 | Low = long lockout; high = short |

## Visual/Audio Requirements

- Heat bar amber at ≥70%, red and flashing at lockout.
- Tracer tint follows `tracerTint(heat/100)`.
- Audio: click on lockout, soft vent on re-arm; no continuous alarm.

## UI Requirements

- Heat bar adjacent to reticle but never covering it.
- Lockout message appears briefly, then fades.

## Acceptance Criteria

- Holding the trigger indefinitely always reaches lockout.
- A locked bank vents to 40 and re-arms even if the trigger is held.
- Tracer colours match `tracerTint` at 0%/70%/100%.
- Unit tests cover all formulas including NaN/negative inputs.
- No state flicker at the 70% warning boundary.

## Open Questions

- Should heat cooling continue while paused? **Resolved:** no.
- Expose heat tuning in settings? *(game-designer)*
