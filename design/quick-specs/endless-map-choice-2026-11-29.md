# Quick Design Spec: Endless Map Choice

**Type**: Addition
**System**: Endless Mode (map selection)
**GDD Reference**: `design/quick-specs/endless-unlock-access-2026-11-28.md`, `design/gdd/game-state-machine.md`
**Date**: 2026-11-29

## Change Summary

Once Endless is unlocked, the hangar dossier shows an **ENDLESS MAP** picker with
all 15 campaign layouts. The chosen map sets the endless sortie's city layout,
spawn point, weather and region palette. Endless difficulty rules are unchanged.

## Rules

1. The picker is hidden until `endlessUnlocked` is true.
2. Selection is a session preference stored in `localStorage` (`ddEndlessMap`);
   it does not change the save schema. Default: mission 15 (the old behaviour).
3. `startEndless()` launches on the stored map. `startEndless(id)` allows a
   one-off map choice without overwriting the preference.
4. The endless mission keeps `id: 99` and `endless: true` for all combat/HUD
   logic; the chosen campaign id is carried as `mapId` and resolved by
   `mapIdForMission()` in Scene, Plane, City and HUD.
5. Header button, mission-list Endless card and the `T` shortcut all use the
   stored map.

## Presentation

- Compact 5×3 grid of mission numbers in the dossier, highlighted selection,
  selected map name below, and a `DEPLOY ENDLESS` button.
- Each button's tooltip shows the mission name and its `mapHint`.

## Edge Cases

- Invalid/stale preference falls back to mission 15 on load; invalid setter
  input clamps to mission 1.
- Choosing a map does not change dragon speed/HP, spawn cadence or rewards.
- Retry after an endless sortie reuses the same `mapId`.

## Acceptance Criteria

- Picker appears only when endless is unlocked; all 15 maps selectable.
- Two endless runs on different map ids produce different city layouts,
  weather and spawn positions.
- Preference survives reload; save schema and migration tests stay green.
- `npm test` and `npm run build` pass.
