# Threat Telegraph System

> **Status**: Approved
> **Author**: user + agents
> **Last Updated**: 2026-11-25
> **Implements Pillar**: Pressure With Purpose; Readable Under Pressure

## Overview

The Threat Telegraph System makes every source of damage visible before it lands.
Dragon breath wind-up, fire spread, boss phase changes and fireball impacts each get
a distinct, legible warning with a minimum lead time. Losing should feel like a
misread, never a cheap shot. It feeds the HUD Priority Ladder and shares the audio
bus with lock cues.

## Player Fantasy

The player reads the attack before it happens and chooses a response. A rising ember
glow means a rooftop is about to burn; a boss phase sting means the pattern is about
to change. There are no invisible hits. This serves *Pressure With Purpose* (threats
are announced) and *Readable Under Pressure* (one clear signal at a time).

## Detailed Design

### Core Rules

1. Every damaging event emits a telegraph at least 0.4 s before damage applies.
2. Telegraph channels: visual (world marker + HUD tier 1), audio (transition-only).
3. At most two telegraphs are shown at once, ranked by time-to-impact.
4. Fireball impacts get a ground reticle that tracks the predicted impact point.
5. Boss phase changes get a screen-edge flash and distinct audio sting.
6. Telegraphs are never disabled by quality tier; only their richness changes.
7. Clouds/weather must not occlude telegraph markers (see Quality Tier GDD, Rule 6).

### States and Transitions

| Event | Telegraph lead | Damage applies |
|---|---|---|
| Dragon breath | 0.6 s | on release |
| Fireball impact | 0.5 s | on arrival |
| Building ignition | 0.4 s | at burn start |
| Boss phase change | 0.8 s | at phase switch |

### Interactions with Other Systems

- **Dragon Raid AI**: emits breath/phase events.
- **City Damage/Fire/Drain**: emits ignition and fire-spread events; consumes delayed damage.
- **HUD Priority Ladder**: receives telegraphs for tier-1 promotion.
- **Audio Feedback Cues**: plays distinct stings per event type.
- **Quality Tier System**: presentation richness only.

## Formulas

- `emitAt = impactTime − leadTime`
- `visible = now ≥ emitAt ∧ now < impactTime`
- `rank = timeToImpact` ascending; show first `maxTelegraphs` (2).

## Edge Cases

- More than two simultaneous telegraphs: keep two soonest, drop the rest.
- Telegraph cancelled (dragon killed mid-wind-up): fade marker over 100 ms, no audio tail.
- Pause: telegraph timers freeze.
- Quality tier low: markers remain, simplified geometry.
- Telegraph over water/off-island: clamped to island bounds.

## Dependencies

**Upstream:** Dragon Raid AI & Routing, City Damage/Fire/Drain, Quality Tier System.

**Downstream:** HUD Priority Ladder, Audio Feedback Cues.

## Tuning Knobs

| Knob | Default | Range | Extremes |
|---|---|---|---|
| `minLeadSeconds` | 0.4 | 0.3–0.8 | Low = unfair; high = sluggish |
| `maxTelegraphs` | 2 | 1–4 | High clutters |
| `markerFadeMs` | 100 | 0–300 | Long = confusing ghosts |
| `bossPhaseLead` | 0.8 | 0.5–1.2 | Long = telegraph dominates |

## Visual/Audio Requirements

- World markers use existing ember/amber palette; HUD pips use tier-1 styling.
- Distinct audio stings: breath (hiss), fireball (rising whistle), boss (low horn).
- No continuous alarms.

## UI Requirements

- Telegraph pips never enter the reserved reticle box.
- HUD shows at most two pips with time-to-impact bars.

## Acceptance Criteria

- Every damaging event in missions 1, 8 and 15 has a visible telegraph ≥0.4 s early.
- No telegraph appears inside the reserved reticle box.
- Cancelled telegraphs fade without audio tail.
- All three quality tiers show telegraph markers with no page errors.
- Pause freezes telegraph timers (verified by frame probe).

## Open Questions

- Should fireball telegraphs show predicted impact on the HUD radar? *(ux-designer)*
- Are boss phase telegraphs also shown in the analyst feed? *(game-designer)*
