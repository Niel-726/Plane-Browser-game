# Quick Design Spec: Endless Unlock & Access

**Type**: Addition
**System**: Endless Mode (unlock + access paths)
**GDD Reference**: `design/gdd/game-state-machine.md` — Core Rules / States and Transitions; `design/gdd/credit-xp-faucets-sinks.md` — Endless faucet rules
**Date**: 2026-11-28

## Change Summary

Endless mode already exists as an unbounded survival sortie with capped XP and
decaying credits. This spec makes its unlock reflect *campaign completion* in all
saves, and adds two direct entry points: a Start Endless button on the M15 victory
screen and a dedicated Endless card in the hangar's final theater mission list.

## Motivation

Players who finished the campaign before Endless was introduced keep a save with
`endlessUnlocked: false` even though all 15 missions are cleared. Also, completing
the final mission currently offers only "Replay" and "Hangar" — the natural next
step (Endless) is buried as a small header icon. Both issues hide a feature that
is already built and paid for.

## Design Delta

Current GDD says (quoting `design/gdd/game-state-machine.md`, Core Rules):

> 7. `NEXT_MISSION` advances to mission `id + 1`; at mission 15 it returns to `hangar`.

This spec changes that to:

`NEXT_MISSION` still returns to `hangar` at mission 15. Separately, `VICTORY` on a
campaign-complete save unlocks Endless; the victory overlay then offers
`START_ENDLESS` as an explicit transition to `playing` with the endless mission.
The hangar offers the same transition from a dedicated mission-list entry. No new
phase is introduced.

## New Rules / Values

1. **Campaign complete** means every mission id 1–15 has a rating greater than 0.
2. On save load (including legacy v1 payloads migrated to v2), if the campaign is
   complete, `endlessUnlocked` is set to `true` and persisted — no replay required.
3. On `VICTORY`, `endlessUnlocked` is set when the post-commit ratings make the
   campaign complete (replaces the previous `m.id === 15` shortcut). The flag is
   sticky: once unlocked it never reverts.
4. `startEndless()` remains gated on `endlessUnlocked` and is otherwise unchanged.
5. UI entry points:
   - Victory overlay after a non-endless campaign-complete win: a "START ENDLESS"
     button plus the `T` hotkey.
   - Hangar final-theater mission list: an Endless card, shown only when unlocked,
     which launches Endless directly without changing `selectedMissionId`.
   - Existing header Endless button remains for all theaters.

## Affected Systems

| System | Impact | Action Required |
|--------|--------|-----------------|
| Game State Machine | `VICTORY` unlock condition; new UI-originated `START_ENDLESS` request | store.js + tests |
| Save Schema & Migration | Retroactive unlock on load; same schema v2 field, no version bump | store.js + tests |
| Hangar UI | New mission-list entry | Hangar.jsx + CSS |
| Result UI | New victory CTA/hotkey | EndOverlay.jsx |
| Economy / Ratings | No change — endless XP cap and reward decay untouched | none |
| Documentation | README feature list and hangar controls | README.md |

## Acceptance Criteria

- [ ] A save with ratings 1–15 loads with `endlessUnlocked: true` and the flag is written back.
- [ ] A save with any mission 1–15 unrated does not auto-unlock Endless.
- [ ] Winning M15 unlocks Endless through the campaign-complete check.
- [ ] Victory overlay shows "START ENDLESS" only after a non-endless campaign-complete win; clicking it or pressing `T` starts an endless sortie.
- [ ] Hangar final theater shows an Endless card when unlocked; clicking it starts Endless.
- [ ] No regression: early-campaign saves stay locked; endless XP cap and coin decay are unchanged; `npm test` passes.

## GDD Update Required?

No. The change only makes existing Endless rules reachable; the GDD's campaign and
endless descriptions remain accurate. This quick spec is the design record.
