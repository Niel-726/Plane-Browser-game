# Save Schema & Migration

> **Status**: Approved
> **Author**: user + agents
> **Last Updated**: 2026-11-25
> **Implements Pillar**: Earned Power; Guided, Not Forced

## Overview

The Save Schema & Migration system owns the single `localStorage` record that
persists player progress. It defines the canonical v2 shape, reads the existing
`protectCitySave_v1` key and the older `dragonDefenseUnlocked` key, validates and
sanitizes every field, migrates to v2 without data loss, and commits atomically
through the Game State Machine's terminal transitions. Without it, a balance or
progression update could silently wipe unlocks, credits, upgrades or ratings.

## Player Fantasy

Returning after an update feels like coming home: the hangar remembers every
aircraft, every upgrade and every rating. The player never sees a "progress reset"
or a mysterious zero balance. If something does go wrong, the game says so plainly
and offers a safe fallback rather than quietly deleting years of progress. This
serves *Earned Power* (progress is real and durable) and *Guided, Not Forced* (no
silent state changes).

## Detailed Design

### Core Rules

1. Canonical v2 shape: `schemaVersion: 2`, `coins`, `xp`, `unlocked`, `ratings`,
   `aircraftUnlocked`, `purchasedAircraft`, `selectedAircraft`, `upgrades` (mirror of
   selected plane), `upgradesByAircraft`, `difficulty`, `endlessUnlocked`, `career`,
   `extra` (forward-compatible unknown fields).
2. Read order: current `SAVE_KEY` → `version === 1` (or a versionless payload under
   `SAVE_KEY`, which is inferred as v1) → run `migrateV1toV2(raw)` → if no save,
   check `LEGACY_KEY` → else defaults.
   Version precedence: `schemaVersion` wins, then legacy `version`, then inferred v1
   when `SAVE_KEY` exists but has no version field.
3. Migration is a chain of pure, testable step functions keyed by `version`; unknown
   fields are preserved in an `extra` namespace.
4. Every field is sanitized with bounds (upgrade levels 0–5, aircraft ids valid,
   numbers finite).
5. Each commit is a single atomic `JSON.stringify` + `setItem`; no partial writes.
6. On parse/migration failure, copy raw data to `protectCitySave_backup`, boot a
   default profile, set a `saveError` notice.
7. All persistent writes originate from the Game State Machine commit payload; UI
   never writes save data.

### States and Transitions

| State | Meaning | Next |
|---|---|---|
| `fresh` | No save found | defaults → hangar |
| `loaded` | Valid v2 | hangar |
| `migrated` | v1 or legacy upgraded to v2 | persist v2 → hangar |
| `recovered` | Corrupt/failed | backup + defaults → hangar with notice |

### Interactions with Other Systems

- **Game State Machine**: sends a single commit payload on each terminal transition.
- **Economy / Upgrades / Ratings / Aircraft Unlock**: provide the fields in that payload.
- **UI**: reads `saveError` only; never writes save data.
- **Settings Persistence**: shares the migration chain for its own keys.

## Formulas

- `version = parsed.schemaVersion ?? parsed.version ?? (SAVE_KEY exists ? 1 : 0)`
- `migrate(raw) = version === 1 ? migrateV1toV2(raw) : version === 2 ? sanitize(raw) : version > 2 ? preserveFuture(raw) : recoverCorrupt(raw)`
- `sanitizeLevel(l) = clamp(floor(l), 0, 5)`; `sanitizeId(id) = valid aircraft id ? id : default`
- `upgradesMirror = upgradesByAircraft[selectedAircraft] ?? ZERO_UPGRADES`
- `commit(payload) = setItem(SAVE_KEY, JSON.stringify({ schemaVersion: 2, ...payload }))`
- `extra = keys(raw) ∖ keys(v2Schema)`

## Edge Cases

- **v1 with both legacy `upgrades` and `upgradesByAircraft`**: prefer per-aircraft;
  migrate legacy only when no entry exists (matches current behavior).
- **Future version (>2)**: `preserveFuture()` — never overwrite; back up raw, boot
  defaults with notice.
- **Corrupt JSON**: `recoverCorrupt()` — back up raw bytes, boot defaults with notice.
- **`localStorage` unavailable or quota exceeded**: in-memory session, notice, no crash.
- **Non-finite numbers → 0**; out-of-range aircraft ids dropped; duplicate keys last-wins.
- **Concurrent tabs**: last write wins (documented, accepted).
- **Save-error notice**: dismissible and does not block play.

## Dependencies

**Upstream:** none (foundation).

**Downstream (hard):** Game State Machine, Credit/XP Faucets & Sinks, Settings
Persistence, Aircraft Unlock & Loadout, Per-Aircraft Upgrade Tracks, Mission Ratings
& Local Endless Records. Each must list this system in its "Depends On" section for
bidirectional consistency.

## Tuning Knobs

| Knob | Default | Range | Extremes |
|---|---|---|---|
| `sanitizeStrict` | false (clamp) | clamp / drop | drop loses data; clamp keeps impossible values bounded |
| `backupKey` | `protectCitySave_backup` | string | collision with player data |
| `maxExtraFields` | 64 | 0–256 | 0 loses forward-compat fields; high bloats storage |

Overflow policy: when `extra` exceeds `maxExtraFields`, drop the oldest extra keys
first; core fields are never dropped.
| `saveErrorNoticeMs` | 8000 | 0–30000 | 0 hides the error; high annoys |

## Visual/Audio Requirements

- Save-error notice uses the existing warning colour palette as a non-blocking
  hangar banner; no new art assets.
- No alarm sound; a soft warning tone only if error audio cues already exist.

## UI Requirements

- Auto-save only; no manual save button.
- Hangar shows a dismissible banner when `saveError` is set.
- Settings may display "Save status: OK / Recovered".

## Acceptance Criteria

- A v1 save with all fields migrates to v2 with identical values.
- Legacy `dragonDefenseUnlocked` unlock is preserved.
- Corrupt JSON → backup created, defaults loaded, notice shown, no crash.
- Future-version save is never overwritten.
- Round-trip v1 → v2 → reload yields identical progress.
- Exactly one `setItem` per commit.
- Non-finite/out-of-range values are sanitized.
- `localStorage` disabled → no crash, session-only play.

## Open Questions

- Expose the backup key to players for manual restore? *(ux-designer)*
- Define a downgrade path for future-version saves? *(systems-designer)*
- Show a one-time "progress migrated" notice after v1→v2? *(ux-designer)*
- Migrate to IndexedDB if save size grows? *(technical-director)*
