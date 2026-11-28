# Hangar Comparison & Mission Select UI

> **Status**: Approved
> **Author**: user + agents
> **Last Updated**: 2026-11-25
> **Implements Pillar**: Earned Power; Guided, Not Forced

## Overview

The Hangar Comparison & Mission Select UI lets players understand the value of every
purchase and choose the right loadout for the next front. It shows before/after stat
deltas for aircraft and upgrades, mission briefs and recommended (advisory) loadouts,
and keeps progression legible without forcing a choice. It is the meta-layer that
makes earned power visible.

## Player Fantasy

Spending credits feels deliberate. The player can see exactly what an upgrade gives,
compare aircraft side by side, and pick a mission with a clear sense of what it
demands. No hidden stats, no surprise purchases. This serves *Earned Power* (visible
power changes) and *Guided, Not Forced* (recommendations, never mandates).

## Detailed Design

### Core Rules

1. Upgrade cards show current value, next value and delta (e.g. `+30% damage`).
2. Aircraft preview shows stats and ownership state; locked aircraft show unlock cost.
3. Mission cards show name, brief, dragon count/speed/health and a recommended loadout
   marked "ADVISORY" — never enforced.
4. Purchases are confirmed by a single click with no modal; insufficient funds disabled.
5. All upgrades are per-aircraft; the stat panel shows the previewed aircraft's levels.
6. Keyboard shortcuts: 1–4 buy upgrades, Q/E cycle aircraft, F difficulty, Enter launch.
7. Hangar is reachable only from Game State Machine phase `hangar`.

### States and Transitions

| State | Meaning | Exit |
|---|---|---|
| `browsing` | default | select aircraft / mission / purchase |
| `previewing` | comparing an unowned aircraft | buy or cycle |
| `confirmed` | purchase applied | back to browsing |

### Interactions with Other Systems

- **Per-Aircraft Upgrades / Aircraft Unlock**: provide stats and costs.
- **Credit/XP Faucets**: provide balance and affordability.
- **Mission Ratings**: provide stars and records per mission.
- **Game State Machine**: `Enter` triggers `START_MISSION`.
- **Save Schema**: persists purchases; never writes directly from UI.

## Formulas

- `delta = nextValue − currentValue`
- `affordable = coins ≥ cost`, `cost = baseCost × (level + 1)`
- `previewUpgrades = owned ? upgradesByAircraft[id] : ZERO_UPGRADES`
- Previewed upgrade values include rank perks and come from the shared pure
  helpers in `src/game/upgradeStats.js`, which mirror the runtime formulas in
  `Plane.jsx`, `Scene.jsx` and `store.js` (engine speed is 8%/level, not 4%).

## Edge Cases

- All upgrades maxed: show `MAX`, disable button.
- Zero coins: disable all purchase buttons with explicit reason.
- Previewing unowned aircraft: show its base stats with zero upgrades.
- Rapid clicks: purchase action idempotent for one level per click.
- Save failure: UI shows notice from Save Schema, remains usable.

## Dependencies

**Upstream:** Per-Aircraft Upgrades, Aircraft Unlock, Credit/XP Faucets, Mission
Ratings, Game State Machine, Save Schema & Migration.

**Downstream:** Tutorial & Accessibility.

## Tuning Knobs

| Knob | Default | Range | Extremes |
|---|---|---|---|
| `deltaPrecision` | 0 | 0–2 decimals | High = noisy |
| `advisoryLabel` | "ADVISORY" | string | Misleading if removed |
| `previewFov` | 40° | 30–55° | Low clips plane; high shrinks it |

## Visual/Audio Requirements

- Existing pixel palette; amber for credits, cyan for stats, red for locked.
- Soft click on purchase; no fanfare that obscures the next action.

## UI Requirements

- Before/after values always adjacent; never replace the current value.
- Advisory loadout visually distinct from enforced requirements.
- Responsive down to 900×600 with scroll, no clipped buttons.

## Acceptance Criteria

- Every purchasable item shows a correct numeric delta in the hangar.
- Maxed and unaffordable items are visibly disabled.
- Advisory loadout never blocks mission start.
- Enter starts the selected mission only when assets are ready.
- No purchase writes save data outside the Game State Machine commit path.

## Open Questions

- Show historical best rating on each mission card? *(ux-designer)*
- Allow loadout save presets? *(game-designer)*
