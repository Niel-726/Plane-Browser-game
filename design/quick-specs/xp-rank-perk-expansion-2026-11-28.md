# Quick Design Spec: XP Rank Perk Expansion

**Type**: Addition
**System**: Pilot Ranks / XP progression
**GDD Reference**: `design/gdd/credit-xp-faucets-sinks.md` — Core Rules, States and Transitions, Formulas, Tuning Knobs
**Date**: 2026-11-28

## Change Summary

Extend the pilot rank ladder from six to nine ranks and add six passive perks:
city HP, extra gun damage, gun cooling, rocket damage, fire-drain resistance and
extra airframe HP. Two existing ranks gain an additional perk; three new ranks
hold the remaining perks.

## Motivation

Ranks were a short ladder whose last perk arrived around the end of a first
campaign, leaving replay and endless with no long-term mastery reward. Players
want progression that visibly hardens the city and improves weapons, not only
credits and reload speed. The hangar already displays rank summaries, so new
ranks are self-documenting with no new UI system.

## Design Delta

Current GDD says (quoting `design/gdd/credit-xp-faucets-sinks.md`, Core Rules):

> 3. Six ranks with fixed thresholds; each rank grants a cumulative passive perk.
>    Higher ranks retain every lower perk.

This spec changes that to:

Nine ranks with fixed thresholds; each rank grants one or more cumulative passive
perks. Higher ranks retain every lower perk. Perk keys owned by multiple ranks
stack additively (`rankPerks()` sums values) rather than being overwritten.

## New Rules / Values

| Rank | Min XP | New perk(s) | Cumulative effect |
|---|---|---|---|
| CADET | 0 | — | no bonus |
| PILOT | 250 | `creditBonus 0.10` | unchanged |
| FLIGHT LEAD | 750 | `rocketSpeed 0.15` | unchanged |
| ACE | 1500 | `gunBonus 0.10` | unchanged |
| COMMANDER | 3000 | `armorBonus 15`, `cityBonus 25` | +15 airframe HP, +25 city HP |
| LEGEND | 6000 | `boostBonus 0.25`, `gunBonus 0.15` | +25% boost regen, gun damage +25% total |
| SENTINEL | 9000 | `coolBonus 0.20`, `armorBonus 10` | +20% gun cooling, airframe HP +25 total |
| VANGUARD | 13000 | `rocketDamage 0.15` | +15% rocket damage |
| WARDEN | 18000 | `drainResist 0.15` | fire damage drains city 15% slower |

- `cityMax = mission.cityHealth + cityBonus`; `cityHealth` starts equal to it so
  star ratios remain comparable across ranks.
- `gunCooling = gunCoolRate(gunLvl) × (1 + coolBonus)`.
- `rocketDamage = 5 × (1 + rocketLvl×0.3) × (1 + rocketDamage)`.
- `cityDrain = fireDrainPerSecond(burning, cityDrainMul × (1 − drainResist))`.
- `rankPerks()` adds numeric perk values across all attained ranks. Single-owner
  results are unchanged from the previous merge behavior.
- No save-schema change: only the derived `xp` value is read; new ranks are
  available retroactively to existing saves with enough XP.

## Affected Systems

| System | Impact | Action Required |
|---|---|---|
| Pilot Ranks | Nine ranks, additive merge | `pilotRanks.js` + tests |
| Game State Machine | `startMission` resolves city/airframe bonuses | `store.js` + tests |
| Scene / combat | Cooling, rocket damage, fire drain multipliers | `Scene.jsx` |
| Hangar UI | Rank summaries render from `RANKS` automatically | verify only |
| Save Schema | No change — `xp` already persisted | none |
| GDD / README | Rank count, table, formulas, knobs, public description | docs updated |

## Acceptance Criteria

- [ ] `pilotRank()` maps 0/250/750/1500/3000/6000/9000/13000/18000 to the nine ranks and caps at WARDEN.
- [ ] `rankPerks(6000).gunBonus` is 0.25 and `rankPerks(9000).armorBonus` is 25; single-owner perks are unchanged.
- [ ] `startMission` applies `cityBonus` to both city health and max health and stacks `armorBonus` with armor upgrades.
- [ ] Scene applies `coolBonus`, `rocketDamage` and `drainResist` to their formulas.
- [ ] Existing saves unlock new ranks retroactively from XP; no migration version bump.
- [ ] No regression: endless XP cap, credit bonus and victory rewards unchanged; `npm test` passes.

## GDD Update Required?

Yes — `design/gdd/credit-xp-faucets-sinks.md`: Core Rules #3, the rank table in
States and Transitions, the Formulas list, Edge Cases note on per-key ownership,
and Tuning Knobs ranges. Applied with this change.
