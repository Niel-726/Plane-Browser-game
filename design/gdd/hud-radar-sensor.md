# HUD Radar Sensor Sweep

> **Status**: Approved
> **Author**: user + agents
> **Last Updated**: 2026-11-29
> **Implements Pillar**: Readable Under Pressure

## Overview

The radar scope gains a sensor layer: a rotating sweep beam, expanding ping
rings, labelled range bands, and a legend whose swatches match the actual pips.
The goal is purely legibility — one glance answers "how far, which way, and is
it a threat?" — without changing what the radar detects.

## Player Fantasy

The scope feels like a live instrument rather than a static map. A beam turns,
a pulse rolls outward, and contacts flash as it passes them, so distance and
bearing read at a glance even in a busy dogfight.

## Detailed Design

### Sweep and pings

- Sweep period: **2400 ms**, rotating clockwise from north (`0° = north`).
- The beam is a conic-gradient tail with a bright leading edge, animated in CSS.
- Three ping rings expand from centre to the outer edge on the same 2400 ms
  period, staggered by one third of a period so one is always mid-expansion.
- The HUD's existing 160 ms tick reads the sweep animation's own local time
  (Web Animations API) and feeds it to the same angle formula the CSS uses, so
  the glow and beam can never drift apart. If no animation is running (reduced
  motion), no contact is illuminated.

### Contacts and illumination

- A contact gains a brief brightness/saturation boost when the sweep bearing is
  within **30°** of its bearing (across the 0/360 seam included).
- Illumination is cosmetic. Every contact stays visible at all times, including
  out-of-range contacts (which keep their directional edge arrow).
- Range bands sit at 1/3 and 2/3 of the scope radius, labelled **220m** and
  **440m**; the outer edge is **650m**, shown in the header.

### Legend

- Swatches are CSS shapes matching the pips: arrow (you), diamond (hostile),
  amber diamond (city), orange diamond (fire).
- Screen-reader labels and `role="list"` semantics are unchanged.

## States and Transitions

| Condition | Presentation |
|---|---|
| Normal | sweep, pings, band labels, pip illumination active |
| `reduceMotion` on / OS reduce-motion | static scope; sweep and pings hidden via CSS (element stays mounted), pips never lit |
| `dimTier2` (load ≥ 3) | whole radar corner fades to 60% with the other tier-2 modules |
| High contrast | tier-1 borders boosted; radar keeps its existing palette |

## Formulas / Constants

- `sweepAngleAt(t) = (t mod 2400) / 2400 × 360`
- `illuminated = shortestAngleDistance(sweepAngle, contactAngle) ≤ 30°`
- `rangeBands = [650/3, 2×650/3, 650]` rounded to whole metres.

Pure implementations live in `src/game/radarSensor.js` and are unit-tested in
`src/__tests__/radarSensor.test.js`.

## Edge Cases

- Tick rate (160 ms) advances the beam ~24°, below the 30° arc, so every
  contact is caught at least once per revolution.
- Narrow viewports keep the 128 px scope; the legend wraps as before.
- Pings and sweep sit at `z-index: 0` beneath rings and contacts; they never
  obscure a pip or the reticle centre.
- Reduced-motion hides `.radar-sweep` and `.radar-ping` via CSS without
  unmounting them, so the animation phase survives a mid-flight setting change.

## Dependencies

- **Upstream**: HUD Priority Ladder (radar is tier 2), game state store
  (`reduceMotion`).
- **Downstream**: none — the sensor layer does not feed targeting or AI.

## Acceptance Criteria

- Beam and pips illuminate in sync; pings expand smoothly without layout shift.
- Range bands and legend symbols are readable at 900×600 and on narrow screens.
- With reduce motion, the scope is static and all contacts remain visible.
- No new React render per frame: HUD still ticks at 160 ms, CSS handles motion.
- Existing radar aria labels and screen-reader announcements are preserved.

## Open Questions

- Should the sweep emit an audible ping? **Resolved:** no — visual only.
- Should contacts only appear when the sweep passes? **Resolved:** no — that
  would be a gameplay change; all contacts remain visible.
