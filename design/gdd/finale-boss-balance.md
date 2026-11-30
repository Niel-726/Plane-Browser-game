# Finale Boss Balance Check

> **Status**: Approved
> **Last Updated**: 2026-11-29
> **Implements Pillar**: Readable Under Pressure (a finale must register as a fight)

## Balance Check: Campaign bosses & mission HP budgets

### Data Sources Analyzed
- `src/config/missions.js`, `src/config/aircraft.js`, `src/config/pilotRanks.js`
- `src/game/balance.js`, `src/game/weapons.js`, `src/game/Scene.jsx`, `src/game/Dragon.jsx`, `src/game/fire.js`
- `design/gdd/game-concept.md`, `design/gdd/credit-xp-faucets-sinks.md`

### Health Summary: CONCERNS → corrected for the finale

| Mission | Dragons | HP each (Vet) | Total HP | Spawn floor | Verdict |
|---|---|---|---|---|---|
| 1–5 | 3–10 | 32–48 | 96–480 | 7–22s | Healthy wave pacing |
| 6–10 | 6–20 | 56–112 | 672–1360 | 13–44s | Healthy; M6/M9 armoured waves add texture |
| 11–14 | 12–30 | 80–114 | 1368–2400 | 26–66s | Healthy; volume, not HP, is the pressure |
| **15** | **1** | **553** | **553** | **0.5s** | **Outlier — no pacing, 4s kill** |

### Outliers Detected

| Item/Value | Expected | Actual | Issue |
|---|---|---|---|
| M15 Dragon King HP | ~4000–5000 for a finale | 553 | Maxed Tempest Mk.II (~116 sustained DPS) killed it in ~5s; no phase 2/3 seen |
| Boss hit radius | comparable to a large target | 6.8 × 5.6 = 38m | Nearly impossible to miss, compounding the short TTK |
| Gun/rocket trade-off | rockets matter vs armour | rockets +2.4 DPS, no armour interaction | Spraying guns was strictly optimal |

### Degenerate Strategies Found
- Hold LMB at the giant boss silhouette: 100% hit rate, three combat phases skipped, win in ~4s.
- No reason to use rockets in the finale.

### Progression Analysis
Sustained DPS (heat-cycled, max upgrades, max rank, Veteran):

| Aircraft | Sustained DPS | Rocket DPS |
|---|---|---|
| Sparrow Mk I | 37.1 | 5.8 |
| Falcon V2 | 54.8 | 5.8 |
| Hawker Hurricane | 63.2 | 5.8 |
| F4U Corsair | 87.7 | 5.8 |
| Tempest Mk.II | 116.2 | 5.8 |

Sustained DPS is heat-cycled: `(60 / heatPerVolley) × volleyDamage` over
that firing time plus the 60-point vent at the level/rank cooling rate. The
earlier 143.5 figure ignored the re-arm threshold. Rocket DPS reflects the
damage raise from 5 to 12 (maxed, max rank, 6 s cooldown).

Earlier bosses (M5/M10) are boss-flagged **swarms** (10 and 20 dragons), so their
small 170/220 HP budgets are correct — their difficulty comes from volume. Only
M15 is a single target with no spawn pacing, so only M15 needs an explicit budget.

### Recommendations (applied)

| Priority | Issue | Fix | Impact |
|---|---|---|---|
| P0 | Finale too short | `bossHealth: 4500` on M15, honoured by `calcDragonHp` | ~60s at perfect aim with a maxed Mk.II; longer with real misses |
| P1 | Boss impossible to miss | Final-boss hit multiplier 6.8 → 4.6 (25.8m at scale 5.6) | Rewards aiming; rockets retain 1.45× bonus |
| P1 | Rockets irrelevant | King gun resistance 0.65; rockets bypass | Guns ~93 DPS, rockets full damage |

Difficulty scaling stays in force: 3600 HP (Rookie), 4500 (Veteran), 5850 (Ace).

### Values That Need Attention
- `MISSIONS[14].bossHealth = 4500` — lower to ~3200 if QA calls the fight tedious.
- `dragonDamageMultiplier` King factor `0.65` — raise to `0.8` to shorten the duel.
- M13/M14 are now tuned by raid pressure (see below), not by raw HP.

### Swarm vs single-target check (2026-11-30)

The 30-dragon wave read as harder than the single Dragon King even though the
King has ~2.4× the effective gun HP. Cause: two rooftop fires drain 3.4 HP/s on
Veteran (6.12 before the Ace fix), so a 100-HP city dies in 29 s while clearing
the old 30-dragon wave needed 46 s of perfect fire. A single boss also presents
one 25.8 m target with a persistent lead ring; a swarm forces target switching
against 13.4 m hitboxes.

| Change | Old | New |
|---|---|---|
| M13 `dragonCount` | 30 | 22 |
| M13 `cityHealth` | 100 (29 s to lose) | 120 (35 s) |
| M14 `cityHealth` | 30 (8.8 s to lose) | 60 (17.6 s) |
| Ace `spawnMul` / `cityDrain` | 0.65 / 1.8 | 0.8 / 1.4 |
| Rocket base damage | 5 (2.4 DPS) | 12 (5.8 DPS) |

M13 now clears inside the city-drain clock (34 s vs 35 s on Veteran), so raids
still have to be intercepted, but a single early fire is no longer an instant loss.

### Acceptance Criteria
- Maxed Mk.II needs 40s+ of sustained fire against the King on Veteran.
- All three combat phases (100/66/33% HP) are observable in a normal run.
- Rockets deal full damage; gun bursts show the armour reduction.
- M5/M10 boss swarms, endless mode and all regular missions keep their old HP.
- Pure rules are covered by `src/__tests__/balance.test.js`.
