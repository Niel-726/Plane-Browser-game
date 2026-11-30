# Predictive Target Lead Indicator

> **Status**: Approved
> **Last Updated**: 2026-11-30
> **Implements Pillar**: Readable Under Pressure

## Overview

Arcade-style predictive aim assist: every visible dragon gets a bracket on its
current position and a lead circle showing where it will be when a bullet
arrives, joined by a dashed tether. Placing the crosshair inside the lead circle
locks on and applies a tiny bullet nudge. Modelled on the lead reticle in
*Skyfang: Dragon Hunters*.

## Architecture

- `src/systems/LeadIndicatorSystem.js` — standalone class + shared instance.
  - `update(dt, camera, player, enemies)` solves intercepts, smooths leads,
    projects to screen space and returns reused contact records.
  - `applyBulletMagnetism(muzzlePos, baseDirection)` applies capped magnetism.
  - Every `THREE.Vector3`, quaternion and contact object is allocated in the
    constructor; the frame loop only mutates them.
- `src/ui/LeadIndicatorOverlay.jsx` — transparent high-DPI canvas, drawn on rAF
  from the system's contact records. No React state updates per frame.
- Scene drives the system in `useFrame`; the HUD overlay only rasterises it.
- The crosshair DOM element, the lead solver and the firing ray all read the
  same `gameRef.reticleX/reticleY` NDC point, so they cannot drift apart.

## Ballistic Math

- `relPos = targetPos - shooterPos`, `relVel = targetVel - shooterVel`
- `a = |relVel|² - bulletSpeed²`, `b = 2·dot(relPos, relVel)`, `c = |relPos|²`
- Smallest positive root of `a·t² + b·t + c = 0`; linear case `t = -c/b` when
  `|a| ≈ 0`. `leadPosition = targetPos + targetVel·t`.
- `bulletSpeed` is imported from `weapons.js` (`LASER_SPEED = 280`), so the
  solver and the actual rounds share one number.
- The smoothed lead uses `alpha = 1 - exp(-18·dt)` (~0.26 at 60 FPS).

### Accuracy to the real gunfire path

Two corrections were required after the first pass:

1. **Origin**: bullets leave the first gun muzzle, not the fuselage centre. The
   system now receives that world position as `player.position`.
2. **Velocity**: `heading × speed` underestimates dragon displacement by ~14×
   (wing blend and combat-phase multipliers are applied in `Dragon.jsx`). Scene
   now measures real per-frame displacement into `d.leadVel` and passes it to
   the solver. Verified live: at 164 m the lead point sat 16.1 m ahead of a
   target moving at ~28 m/s, matching a 0.59 s bullet flight time.

## HUD Presentation

- Amber `(#f59e0b)` corner brackets with designation and rounded `XXXM`.
- Gold `(#fbbf24)` lead ring + centre dot; style follows the Aim Assist Style
  setting (circle / brackets / dot / cross).
- Dashed amber tether from bracket centre to the lead circle edge.
- Within `24px` of the crosshair: crimson `(#ef4444)` lock feedback, brighter
  outer ring and highlighted bracket. The lock releases at `34px`, so hovering
  on the boundary cannot make it strobe.
- Hidden with the Aim Assist toggle; cleared when the sortie ends.

### Motion stability

A HUD that updates raw per-frame values reads as shaking even when the world is
smooth. The following layers remove that:

1. **Camera refresh** — `update()` calls `camera.updateMatrixWorld(true)` before
   projecting. The renderer only refreshes `matrixWorldInverse` during render,
   so projecting in `useFrame` would otherwise use the previous frame's camera.
2. **Screen-space damping** — target and lead screen positions use
   `1 - exp(-40·dt)` with a `0.35px` deadband, removing camera micro-shake and
   sub-pixel mouse quantisation without visible lag.
3. **Size and readout damping** — bracket size eases at `10/s`; the `XXXM`
   readout only steps after ~2 m of real change, so closing targets do not make
   the digits strobe.
4. **Lock hysteresis** — acquire inside `24px`, keep until `34px`, with a small
   bias toward the current target so two nearby leads cannot ping-pong.
5. **Overlay fades** — markers fade in/out at `16/s` / `10/s` instead of popping.
6. **Composited reticle** — the crosshair is positioned on rAF with
   `translate3d(...)` (not `left/top`) and a `0.5px` deadband, so the scaled HUD
   layer cannot introduce layout-rounding jitter.

## Bullet Magnetism

While locked, each machine-gun round is nudged toward the 3D lead point by at
most **2°**, scaled with angular error. No snap, no effect when unlocked.

## Edge Cases

- Targets behind the camera (`projected.z > 1`), dead, or beyond 700 m are
  skipped; intercepts beyond 8 s are ignored.
- Newly seen enemies initialise the smoothed lead at the raw solution (no glide
  in from the origin). Stale states are pruned each frame.
- Rocket speed raised from 95 to **190** (shared `ROCKET_SPEED`) and homing uses
  the same constant, so rockets can actually catch dragons.

## Acceptance Criteria

- Lead circle tracks the real bullet intercept within a few metres at typical
  engagement ranges.
- Lock acquires inside 24 px and releases at 34 px; magnetism never exceeds 2°.
- Markers hold steady against camera shake and frame-rate variation; the
  crosshair stays locked to the firing ray.
- No Vector3 allocation in `update()`; HUD React state untouched per frame.
- `npm test` and `npm run build` pass (`src/__tests__/leadIndicator.test.js`).
