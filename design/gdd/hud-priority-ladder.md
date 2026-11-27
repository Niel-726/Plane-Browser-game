# HUD Priority Ladder

> **Status**: Approved
> **Author**: user + agents
> **Last Updated**: 2026-11-25
> **Implements Pillar**: Readable Under Pressure; Spectacle That Never Lies

## Overview

The HUD Priority Ladder replaces a flat pile of overlays with a declared hierarchy:
**threat → city → plane → ambient**. Tier-1 signals (lock ring, incoming attack
telegraphs) are always visible; lower tiers collapse, dim or move to the periphery
under load. It owns reticle framing, radar, gun heat, rocket readiness, analyst feed
and tutorial prompts, and guarantees the reticle centre is never occluded.

## Player Fantasy

One glance tells the player what matters. In the busiest dogfight the HUD goes quiet
except for the lock ring and the warning that matters now. The interface feels like a
calm co-pilot, not a wall of telemetry. This serves *Readable Under Pressure* and
*Spectacle That Never Lies* (drama never hides the tactical picture).

## Detailed Design

### Core Rules

1. Every HUD element declares a priority tier and a collapse rule.
2. Tier 1 always visible: reticle, lock ring, lead pip, active threat telegraph.
3. Tier 2 (city health, rocket readiness, target count) stays visible but dims under load.
4. Tier 3 (analyst chatter, detailed radar legend, debug stats) collapses when
   `threatCount ≥ 4` or `planeHealth < 30`.
5. Tutorial prompts appear only in missions 1 and 4, and never during an active lock.
6. Reticle centre rectangle (96×96 px at 900×600) is reserved — no other element may
   render inside it.
7. HUD reads game state through selectors; no per-frame React re-renders introduced.

### States and Transitions

| Load condition | Presentation |
|---|---|
| `threatCount < 4` and healthy | all tiers visible |
| `threatCount ≥ 4` | tier 3 collapsed, tier 2 dimmed |
| `planeHealth < 30` | tier 3 collapsed, critical-health pulse |
| active lock | tutorial suppressed, lock ring emphasised |
| paused | tier 1 frozen, pause overlay on top |

### Interactions with Other Systems

- **Target Acquisition**: lock state and lead-pip position.
- **Threat Telegraph System**: active warnings to promote to tier 1.
- **Gun Heat / Rocket systems**: readiness values for tier 2.
- **Quality Tier System**: presentation style, never element removal.
- **Game State Machine**: phase gating (no HUD in hangar/victory).

## Formulas

- `load = threatCount + (burningCount × 0.5) + (planeHealth < 30 ? 2 : 0)`
- `collapseTier3 = load ≥ 4`
- `dimTier2 = load ≥ 3`
- `reservedReticle = { cx ± 48px, cy ± 48px }` at 900×600 reference resolution.

## Edge Cases

- Multiple simultaneous telegraphs: show at most two, ordered by time-to-impact.
- Small viewports (<800×600): collapse tier 3 by default.
- High-contrast setting: boost tier 1 borders, never remove elements.
- Reduce-motion setting: replace pulses with static colour changes.
- Lock acquired while tier 3 visible: tier 3 collapses immediately.

## Dependencies

**Upstream (hard):** Target Acquisition & Reticle Lock, Threat Telegraph System,
Gun Heat & Firing Rhythm, Game State Machine, Quality Tier System.

**Downstream:** Tutorial & Accessibility.

## Tuning Knobs

| Knob | Default | Range | Extremes |
|---|---|---|---|
| `collapseThreshold` | 4 | 2–8 | Low = sparse HUD; high = clutter |
| `dimThreshold` | 3 | 2–6 | Low = dim too early |
| `reservedBoxPx` | 96 | 64–140 | Low allows occlusion; high wastes space |
| `maxTelegraphs` | 2 | 1–4 | High overwhelms |

## Visual/Audio Requirements

- Lock ring states exactly as defined in the Target Acquisition GDD.
- Tier 3 collapse uses fade (150 ms) unless reduce-motion is set.
- No new art; reuse existing pixel palette and borders.

## UI Requirements

- HUD scale setting adjusts all tiers uniformly; reserved box scales with DPR.
- Analyst feed toggle can permanently hide tier 3.
- All HUD text uses existing font and contrast rules.

## Acceptance Criteria

- Reserved reticle box contains no other HUD element at 900×600 and 1280×720 in all tiers.
- At `threatCount ≥ 4` tier 3 is hidden and tier 2 dimmed.
- Tutorial prompts never appear during `locked`.
- No new React re-render per frame attributable to HUD load evaluation.
- QA captures at missions 1, 8, 15 show legible tier 1 in all quality tiers.

## Open Questions

- Should the radar be tier 2 or tier 3? **Resolved:** tier 2 (city/fire pips matter).
- Should players customise tier assignment? *(ux-designer)*
