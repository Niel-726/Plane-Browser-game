# Systems Index: Dragon Defense — Clarity & Mastery Pass

> **Status**: Under Review
> **Created**: 2026-11-25
> **Last Updated**: 2026-11-25
> **Source Concept**: design/gdd/game-concept.md

---

## Overview

Dragon Defense is an existing browser arcade flight-combat game: the player flies
vintage warbirds, acquires dragons in a mouse-free reticle, and protects a
procedurally generated city from raids across 15 missions. This index decomposes
the **Clarity & Mastery improvement pass** into 21 systems spanning core state,
combat, progression, economy/persistence and presentation. The design order follows
the dependency graph: foundations first, then core gameplay, then the HUD and
feedback systems that wrap them. The pillars — especially *Readable Under Pressure*
and *Pressure With Purpose* — drive the priority of the HUD Priority Ladder and
Threat Telegraph System, which are MVP-tier alongside the reticle lock they support.

---

## Systems Enumeration

| # | System Name | Category | Priority | Status | Design Doc | Depends On |
|---|-------------|----------|----------|--------|------------|------------|
| 1 | Game State Machine (inferred) | Core | MVP | Approved | design/gdd/game-state-machine.md | — |
| 2 | Quality Tier System (inferred) | Core | MVP | Approved | design/gdd/quality-tier-system.md | — |
| 3 | Save Schema & Migration | Persistence | MVP | Approved | design/gdd/save-schema-migration.md | — |
| 4 | Flight Controller & Camera (inferred) | Core | Vertical Slice | Not Started | — | Game State Machine |
| 5 | Credit/XP Faucets & Sinks | Economy | Vertical Slice | Approved | design/gdd/credit-xp-faucets-sinks.md | Game State Machine, Save Schema & Migration |
| 6 | Settings Persistence (inferred) | Persistence | Alpha | Not Started | — | Save Schema & Migration |
| 7 | Difficulty Modifier System | Gameplay | Vertical Slice | Not Started | — | Game State Machine |
| 8 | City Damage, Fire & Drain | Gameplay | Vertical Slice | Not Started | — | Game State Machine |
| 9 | Dragon Raid AI & Routing | Gameplay | Vertical Slice | Not Started | — | Game State Machine, Difficulty Modifier System |
| 10 | Target Acquisition & Reticle Lock | Gameplay | MVP | Approved | design/gdd/target-acquisition-reticle-lock.md | Flight Controller & Camera, Dragon Raid AI & Routing |
| 11 | Gun Heat & Firing Rhythm | Gameplay | MVP | Approved | design/gdd/gun-heat-firing-rhythm.md | Flight Controller & Camera |
| 12 | Rocket & Special Weapons | Gameplay | Alpha | Not Started | — | Target Acquisition & Reticle Lock, Dragon Raid AI & Routing |
| 13 | Boss Phase & Encounter Logic (inferred) | Gameplay | Alpha | Not Started | — | Dragon Raid AI & Routing |
| 14 | Aircraft Unlock & Loadout | Progression | Vertical Slice | Not Started | — | Save Schema & Migration, Credit/XP Faucets & Sinks |
| 15 | Per-Aircraft Upgrade Tracks | Progression | Vertical Slice | Not Started | — | Credit/XP Faucets & Sinks, Save Schema & Migration |
| 16 | Mission Ratings & Local Endless Records | Progression | Alpha | Not Started | — | Game State Machine, Save Schema & Migration |
| 17 | HUD Priority Ladder | UI | MVP | Approved | design/gdd/hud-priority-ladder.md | Target Acquisition, Gun Heat, City Damage, Dragon Raid AI |
| 18 | Threat Telegraph System | UI | MVP | Approved | design/gdd/threat-telegraph-system.md | Dragon Raid AI, Boss Phase Logic, City Damage/Fire/Drain |
| 19 | Hangar Comparison & Mission Select UI | UI | MVP | Approved | design/gdd/hangar-comparison-ui.md | Aircraft Unlock, Per-Aircraft Upgrades, Mission Ratings |
| 20 | Audio Feedback Cues (inferred) | Audio | Vertical Slice | Not Started | — | Target Acquisition, Gun Heat, Threat Telegraph |
| 21 | Tutorial & Accessibility Options (inferred) | Meta | Full Vision | Not Started | — | HUD Priority Ladder, Settings Persistence, Quality Tiers |

---

## Categories

| Category | Description | Systems in this index |
|----------|-------------|----------------------|
| **Core** | Foundation systems everything depends on | Game State Machine, Quality Tier System, Flight Controller & Camera |
| **Gameplay** | The systems that make the game fun | Difficulty Modifiers, City Damage/Fire/Drain, Dragon Raid AI, Target Acquisition, Gun Heat, Rockets, Boss Phases |
| **Progression** | How the player grows over time | Aircraft Unlock & Loadout, Per-Aircraft Upgrades, Ratings & Records |
| **Economy** | Resource creation and consumption | Credit/XP Faucets & Sinks |
| **Persistence** | Save state and continuity | Save Schema & Migration, Settings Persistence |
| **UI** | Player-facing information displays | HUD Priority Ladder, Threat Telegraph, Hangar Comparison & Mission Select |
| **Audio** | Sound and music systems | Audio Feedback Cues |
| **Meta** | Systems outside the core game loop | Tutorial & Accessibility Options |

---

## Priority Tiers

| Tier | Definition | Target Milestone | Systems |
|------|------------|------------------|---------|
| **MVP** | Required for the core loop to function and for the improvement hypothesis to be testable | First playable prototype of the pass | 1, 2, 3, 10, 11, 17, 18, 19 |
| **Vertical Slice** | Required for one complete, polished front (missions 1–5) | Vertical slice / demo | 4, 5, 7, 8, 9, 14, 15, 20 |
| **Alpha** | All features present in rough form | Alpha milestone | 6, 12, 13, 16 |
| **Full Vision** | Polish, onboarding and nice-to-haves | Beta / Release | 21 |

---

## Dependency Map

### Foundation Layer (no dependencies)

1. **Game State Machine** — defines hangar/playing/victory/defeat phases every other system reads.
2. **Quality Tier System** — central render budgets; UI and feedback must respect them.
3. **Save Schema & Migration** — defines the persisted data shape for all progression and economy systems.

### Core Layer (depends on foundation)

1. **Flight Controller & Camera** — depends on: Game State Machine
2. **Credit/XP Faucets & Sinks** — depends on: Game State Machine, Save Schema & Migration
3. **Settings Persistence** — depends on: Save Schema & Migration
4. **Difficulty Modifier System** — depends on: Game State Machine
5. **City Damage, Fire & Drain** — depends on: Game State Machine
6. **Dragon Raid AI & Routing** — depends on: Game State Machine, Difficulty Modifier System

### Feature Layer (depends on core)

1. **Target Acquisition & Reticle Lock** — depends on: Flight Controller & Camera, Dragon Raid AI
2. **Gun Heat & Firing Rhythm** — depends on: Flight Controller & Camera
3. **Rocket & Special Weapons** — depends on: Target Acquisition, Dragon Raid AI
4. **Boss Phase & Encounter Logic** — depends on: Dragon Raid AI
5. **Aircraft Unlock & Loadout** — depends on: Save Schema, Credit/XP Faucets
6. **Per-Aircraft Upgrade Tracks** — depends on: Credit/XP Faucets, Save Schema
7. **Mission Ratings & Local Endless Records** — depends on: Game State, Save Schema

### Presentation Layer (depends on features)

1. **HUD Priority Ladder** — depends on: Target Acquisition, Gun Heat, City Damage, Dragon Raid AI
2. **Threat Telegraph System** — depends on: Dragon Raid AI, Boss Phases, City Damage/Fire/Drain
3. **Hangar Comparison & Mission Select UI** — depends on: Aircraft Unlock, Per-Aircraft Upgrades, Ratings & Records
4. **Audio Feedback Cues** — depends on: Target Acquisition, Gun Heat, Threat Telegraph

### Polish Layer (depends on everything)

1. **Tutorial & Accessibility Options** — depends on: HUD Priority Ladder, Settings Persistence, Quality Tiers

---

## Recommended Design Order

| Order | System | Priority | Layer | Agent(s) | Est. Effort |
|-------|--------|----------|-------|----------|-------------|
| 1 | Game State Machine | MVP | Foundation | game-designer, gameplay-programmer | S |
| 2 | Save Schema & Migration | MVP | Foundation | systems-designer, security-engineer | M |
| 3 | Quality Tier System | MVP | Foundation | technical-director, engine-programmer | S |
| 4 | Target Acquisition & Reticle Lock | MVP | Feature | game-designer, ux-designer, gameplay-programmer | L |
| 5 | Gun Heat & Firing Rhythm | MVP | Feature | systems-designer, gameplay-programmer | M |
| 6 | HUD Priority Ladder | MVP | Presentation | ux-designer, ui-programmer, art-director | L |
| 7 | Threat Telegraph System | MVP | Presentation | game-designer, art-director, sound-designer | M |
| 8 | Hangar Comparison & Mission Select UI | MVP | Presentation | ux-designer, ui-programmer | M |
| 9 | Flight Controller & Camera | Vertical Slice | Core | gameplay-programmer | M |
| 10 | Dragon Raid AI & Routing | Vertical Slice | Core | ai-programmer, gameplay-programmer | L |
| 11 | City Damage, Fire & Drain | Vertical Slice | Core | systems-designer, gameplay-programmer | M |
| 12 | Difficulty Modifier System | Vertical Slice | Core | systems-designer | S |
| 13 | Credit/XP Faucets & Sinks | Vertical Slice | Core | economy-designer | M |
| 14 | Aircraft Unlock & Loadout | Vertical Slice | Feature | game-designer | S |
| 15 | Per-Aircraft Upgrade Tracks | Vertical Slice | Feature | economy-designer, systems-designer | M |
| 16 | Audio Feedback Cues | Vertical Slice | Presentation | sound-designer, audio-director | S |
| 17 | Rocket & Special Weapons | Alpha | Feature | gameplay-programmer | M |
| 18 | Boss Phase & Encounter Logic | Alpha | Feature | ai-programmer, game-designer | M |
| 19 | Mission Ratings & Local Endless Records | Alpha | Feature | systems-designer | S |
| 20 | Settings Persistence | Alpha | Core | tools-programmer | S |
| 21 | Tutorial & Accessibility Options | Full Vision | Polish | ux-designer, accessibility-specialist | M |

---

## Circular Dependencies

- **None found.** The dependency graph is a clean DAG. The closest coupling is
  *Target Acquisition & Reticle Lock* ↔ *Dragon Raid AI & Routing*: the lock reads
  dragon state, while the AI never reads lock state, so there is no cycle. If a
  future feature makes dragons react to being locked, define a read-only
  `lockTargetId` contract rather than a two-way dependency.

---

## High-Risk Systems

| System | Risk Type | Risk Description | Mitigation |
|--------|-----------|-----------------|------------|
| Save Schema & Migration | Technical | Current save has no internal version field; a bad migration can destroy player progress | Add `schemaVersion`, preserve unknown fields, keep backup key, round-trip tests before Phase 3 |
| Dragon Raid AI & Routing | Scope | Bottleneck — city damage, reticle lock, rockets and telegraphs all depend on its state | Define a stable read-only dragon-state interface early; prototype routing before full balance pass |
| Target Acquisition & Reticle Lock | Design | It is the core moment; a wrong lead/lock model makes the whole game feel bad | Prototype lock states and playtest before committing HUD design |
| HUD Priority Ladder | Design | Clarity vs Challenge tension — removing elements may hide critical information | Playtest collapse rules at 900×600 and 1280×720; keep reticle centre clear |
| Credit/XP Faucets & Sinks | Balance | Endless mode is an uncapped faucet; tuning can trivialise unlocks | Apply reward decay/cap; use `/balance-check` baseline before changing values |

---

## Progress Tracker

| Metric | Count |
|--------|-------|
| Total systems identified | 21 |
| Design docs started | 9 |
| Design docs reviewed | 9 |
| Design docs approved | 9 |
| MVP systems designed | 8/8 |
| Vertical Slice systems designed | 1/8 |

---

## Next Steps

- [ ] Review and approve this systems enumeration
- [ ] Design MVP-tier systems first (use `/design-system [system-name]`), starting with Game State Machine
- [ ] Run `/design-review` on each completed GDD
- [ ] Run `/gate-check pre-production` when MVP systems are designed
- [ ] Prototype the highest-risk system early (`/prototype [target-acquisition]`)
- [ ] Plan the first implementation sprint with `/sprint-plan new`
