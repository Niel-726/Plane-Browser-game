# Credit/XP Faucets & Sinks

> **Status**: Designed (pending review)
> **Author**: user + systems agents
> **Last Updated**: 2026-11-28
> **Implements Pillar**: Earned Power (supporting: Guided, Not Forced)

---

## Overview

Credit/XP Faucets & Sinks governs the two meta currencies of Dragon Defense.
Credits are the **spendable** currency: kills and mission victories pay credits,
which buy aircraft and per-aircraft upgrades. XP is a **non-spendable, account-wide
mastery meter**: it is earned 1:1 with combat credits and +100 per campaign
victory, and reaching a Pilot Rank grants a cumulative passive perk. There are no
XP sinks and no rank gates — ranks reward play without blocking campaign progress.
Without this system XP is a redundant counter with no gameplay effect.

Interaction is passive: the player flies, earns, and ranks up. The player reviews
their standing and the exact perk list in the hangar's Record drawer; there is no
purchase decision for XP.

---

## Player Fantasy

"Every sortie makes me a better pilot, and the game tells me exactly how."
This serves **Earned Power**: *power must be visibly purchased and mastered, never
granted invisibly.* Ranks are mastered through kills (the core verb), and the
hangar shows each rank's benefit with an unlocked/locked state, so the passive
bonus is never a hidden multiplier. It also serves **Guided, Not Forced**: ranks
recommend a path of mastery but never mandate a loadout or lock content.

Reference feeling: a military service record — ribbons with concrete privileges,
not a vague level number.

---

## Detailed Design

### Core Rules

1. XP is persisted (`xp`, save v2), non-negative, and never decreases or is spent.
2. XP is earned 1:1 with combat credits **on a first clear**: every `earnCoins(n)`
   adds the same final amount to both `coins` and `xp`. A replay of an already
   cleared campaign mission pays 50% credits and 25% XP instead. Victory adds a
   flat +100 XP on a first clear only.
3. Nine ranks with fixed thresholds; each rank grants one or more cumulative
   passive perks. Higher ranks retain every lower perk, and perks sharing a key
   stack additively (`rankPerks()` sums values across attained ranks).
4. Ranks are account-wide, independent of aircraft and difficulty. They never
   gate missions, aircraft, upgrades or difficulties.
5. Credits are the only sink-bearing currency: upgrades cost `baseCost × (lvl+1)`;
   aircraft cost their listed price. These sinks are unchanged.
6. Endless mode caps only XP at `ENDLESS_XP_CAP` per sortie; credits stay uncapped
   (existing decay still applies to both payouts before the cap).
7. The 200-coin bounty belongs only to the single finale boss (`isFinalBoss`).
   M5/M10 are boss-flagged **swarms**; their escorts pay the standard 25.
8. Victory pays `100 + 20 × missionId` credits and +100 XP only on a first clear.
   Repeats pay a flat 20 credits and no XP.

### States and Transitions

| Rank | Min XP | New perk | Cumulative effect |
|---|---|---|---|
| CADET | 0 | — | no bonus |
| PILOT | 250 | `creditBonus 0.10` | +10% credits from kills |
| FLIGHT LEAD | 750 | `rocketSpeed 0.15` | above + rocket reload ×0.85 |
| ACE | 1500 | `gunBonus 0.10` | above + gun damage ×1.10 |
| COMMANDER | 3000 | `armorBonus 15`, `cityBonus 25` | above +15 airframe HP, +25 city HP |
| LEGEND | 6000 | `boostBonus 0.25`, `gunBonus 0.15` | above +25% boost regen, gun damage ×1.25 |
| SENTINEL | 9000 | `coolBonus 0.20`, `armorBonus 10` | above +20% gun cooling, airframe HP +25 |
| VANGUARD | 13000 | `rocketDamage 0.15` | above +15% rocket damage |
| WARDEN | 18000 | `drainResist 0.15` | above −15% city drain from fires |

Transitions are one-way and automatic when `xp ≥ RANKS[i].min`. Max rank is
terminal; XP may keep accumulating but grants no further perks. The per-run
endless XP budget resets on every `startMission`.

### Interactions with Other Systems

- **Game State Machine** (upstream): `playing → victory` commits +100 XP once;
  `playing → defeat` commits no XP. `startMission` resets the run XP budget and
  resolves the armor and city perks into `planeMaxHealth` and `cityHealth/maxHealth`.
- **Save Schema & Migration** (upstream): `xp` already exists in v2 and is
  preserved by `migrateV1toV2`. The new `runXp` is session-only and not written to
  disk, so **no schema/version change is required**.
- **Scene / combat**: reads `rankPerks(xp)` once per frame for gun damage, gun
  cooling, rocket cooldown, rocket damage and fire-drain resistance; applies the
  credit bonus inside `earnCoins`.
- **Flight model**: reads `boostBonus` for non-boosting regen.
- **Aircraft Unlock & Loadout (#14)** and **Per-Aircraft Upgrade Tracks (#15)**
  (downstream): read credits and XP as before; rank perks stack on top of
  per-aircraft upgrades and are owned by this system, not duplicated there.

---

## Formulas

- `rankIndex = max{ i : xp ≥ RANKS[i].min }`; `rankPerks(xp) = Σ RANKS[0..rankIndex].perks` (numeric keys summed)
- `basePay = round((isFinalBoss ? 200 : 25) × coinMul × endlessDecay)`
- `base = round(basePay × (1 + creditBonus))`
- First clear: `earned = base`, `xpRaw = base`
- Replay: `earned = round(base × 0.5)`, `xpRaw = round(base × 0.25)`
- Endless (never a replay): `earned = base`, `xpGain = min(base, max(0, ENDLESS_XP_CAP − runXp))`
- Campaign: `xpGain = xpRaw`; `runRepeat` derives from `ratings[mission.id]` at launch
- `rocketCdMax = max(6, (12 − rocketLvl×1.2) × (1 − rocketSpeed))`
- `gunDamage = ac.gunDamage × (1 + gunLvl×0.3) × (1 + gunBonus)`
- `planeMax = ac.health + armorLvl×25 + armorBonus`
- `cityMax = mission.cityHealth + cityBonus`; `cityHealth` starts at `cityMax`
- `gunCooling = gunCoolRate(gunLvl) × (1 + coolBonus)`
- `rocketDamage = 5 × (1 + rocketLvl×0.3) × (1 + rocketDamagePerk)`
- `fireDrain = fireDrainPerSecond(burning, cityDrainMul × (1 − drainResist))`
- `boostRegen = (14 + engineLvl×3) × (1 + boostBonus)` per second, clamped to 100

### Tuning baseline (from `/balance-check`, 2026-11-25)

A clean Veteran campaign pays ~8,600–8,900 credits vs ~41,550 to max every
aircraft — replay is required by design, but at half credits and quarter XP.
The earlier ~14,370 figure included a leak: all 10 M5 and 20 M10 escorts were
boss-flagged and paid 200 each; only the M15 finale boss should pay that bounty.
XP accrues from kills plus 100/first victory; a first run lands around COMMANDER
to LEGEND. SENTINEL through WARDEN are long-term replay/endless goals — the 500-XP
endless cap and the 25% replay XP multiplier together prevent skipping that curve.

---

## Edge Cases

- **At zero XP**: CADET, empty perk set; all formulas reduce to shipped values.
- **Beyond WARDEN**: rank stays WARDEN; `rankPerks` unchanged; progress bar caps
  at 100% with `toGo = 0`.
- **Invalid/negative XP from a corrupt save**: `pilotRank` clamps to 0; migration
  already rejects negative values.
- **Endless cap boundary**: if `runXp = 480` and a kill pays `earned = 28` credits,
  only 20 XP is credited while all 28 credits are paid.
- **Simultaneous perks**: perk values are summed across attained ranks, never
  multiplied together; `gunBonus` and `armorBonus` have two owners each and add
  cleanly. Drain resistance is capped by its small value (0.15), so it can never
  zero out city damage.
- **Endless victory**: `victory()` returns early for endless, so the +100 flat XP
  is not applied there — only the capped per-kill XP.
- **Replay boundary**: a mission counts as cleared once `ratings[id] ≥ 1`; the
  replay flag is latched at `startMission`, so it cannot change mid-sortie.
- **Boss swarms**: M5/M10 escorts look like bosses but pay standard kill credits;
  only `isFinalBoss` (M15, endless bosses) earns the 200-coin bounty.
- **Save migration failure**: unchanged behavior — backup key retained, fresh
  profile with a visible notice; rank perks derive from whatever XP survives.

---

## Dependencies

- **Hard (upstream)**: Game State Machine, Save Schema & Migration — both approved.
- **Hard (implementation)**: `src/config/pilotRanks.js` is the single source of
  truth for ranks, perks and the endless cap; store, Scene, Plane and Hangar all
  import it. No duplicated rank table remains in `Hangar.jsx`.
- **Soft (downstream)**: Aircraft Unlock & Loadout (#14), Per-Aircraft Upgrade
  Tracks (#15) — consume credits/XP but need no change to honor rank perks.
- **No circular dependencies introduced.**

---

## Tuning Knobs

| Knob | Location | Safe range | Extreme behavior |
|---|---|---|---|
| Rank thresholds | `RANKS[].min` | 0–20000, strictly increasing | Too low → ranks granted instantly; too high → dead meter |
| Perk values | `RANKS[].perks` | credit/gun/boost/cool/rocketDamage/drainResist 0–0.5; rocketSpeed 0–0.5; armorBonus 0–50; cityBonus 0–100 | Too high → trivializes combat or economy; drainResist ≥1 would cancel city damage |
| `ENDLESS_XP_CAP` | `pilotRanks.js` | 200–2000 | 0 → endless grants no XP; very high → one-run LEGEND |
| `REPEAT_REWARD` | `store.js` | credits 0.25–0.75, xp 0–0.5 | 1/1 → replay-farming cheat; 0/0 → replays feel pointless |
| Endless decay | `Scene.jsx` (existing) | floor 0.35 | Unchanged by this design |

Do not duplicate the mission/coin tuning knobs from `game-concept.md`; this system
only reads their outputs.

---

## Visual/Audio Requirements

Rank-up is a meta (hangar) event, so no in-flight audio cue is required. The
hangar Record drawer shows the rank name, XP bar, exact progress to next rank,
and the full perk list with unlocked entries highlighted — satisfying "visible,
not invisible". Optional future polish: a short rank-up toast on returning to the
hangar.

---

## UI Requirements

- `Hangar.jsx` imports `RANKS` and `pilotRank` from the shared config; the local
  rank table is removed.
- Record drawer lists all five perks with `<b>RANK NAME</b> benefit` and an
  `unlocked` class for ranks at or below the current rank.
- Existing top-bar XP chip (`.ht-xp`) is unchanged; it shows rank name, total XP,
  percentage and "TO GO".

---

## Acceptance Criteria

1. `pilotRank` maps all nine thresholds correctly, including max rank and invalid input.
2. `rankPerks` is cumulative and additive; WARDEN contains every perk; CADET contains none.
3. Campaign `earnCoins(n)` still adds exactly `n` XP (1:1) at CADET.
4. PILOT credit bonus applies to both credits and XP.
5. Endless XP is capped at 500 per run while credits remain uncapped; budget resets
   on each sortie.
6. COMMANDER armor/city perks raise `planeMaxHealth` by 15 and `cityHealth/maxHealth`
   by 25 at mission start; SENTINEL stacks another +10 airframe HP.
7. No existing save loses XP/coins through migration; no schema version bump.
8. `npm test` passes including `pilotRanks.test.js`; `npm run build` passes.

---

## Open Questions

- Should a rank-up emit a hangar toast/audio sting? (Owner: UX; target: post-MVP)
- Should LEGEND grant a cosmetic hangar badge in addition to the perk? (Owner: Art)
- Does `ENDLESS_XP_CAP = 500` need playtest tuning? (Owner: Balance; target: next playtest)
