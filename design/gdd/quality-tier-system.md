# Quality Tier System

> **Status**: Approved
> **Author**: user + agents
> **Last Updated**: 2026-11-25
> **Implements Pillar**: Spectacle That Never Lies; Readable Under Pressure

## Overview

The Quality Tier System is the single source of truth for render cost. It resolves
a player setting (`auto | low | medium | high`) into one bundle of budgets — shadow
resolution, environment resolution, post-FX, ambient occlusion, DPR, anisotropy,
cloud count and bloom — and exposes a single hook every visual system reads. It also
owns capability sniffing for `auto`, texture-anisotropy clamping and tone mapping.
Without it, each visual system guesses quality independently: low-end devices stutter
while high-end devices look flat.

## Player Fantasy

The game looks its best on the player's machine without requiring them to understand
graphics settings. On a weak device the fight stays readable — telegraphs, reticle
and HUD remain clear even when shadows and bloom disappear. On a strong device the
city feels rich and cinematic. The player never sees a quality knob that silently
removes critical information. This serves *Spectacle That Never Lies* (visual drama
never obscures the tactical picture) and *Readable Under Pressure* (clarity survives
at the lowest tier).

## Detailed Design

### Core Rules

1. Exactly four settings: `auto`, `low`, `medium`, `high`, persisted as `ddQuality`
   with default `auto`.
2. `resolveTier(setting)` returns a concrete tier; `auto` never selects `high`,
   because CPU/memory cannot reveal GPU performance.
3. The tier bundle contains: `shadowMap`, `envResolution`, `postFx`, `ao`, `maxDpr`,
   `anisotropy`, `shadowRadius`, `cloudCount`, and `bloom` (or `null`).
4. A single hook (`useQualityTier`) returns the resolved bundle. Visual systems read
   it; they never sniff device capabilities themselves.
5. `low` has no EffectComposer. Pixelation is achieved by rendering into a smaller
   framebuffer and scaling with CSS nearest-neighbour (`effectiveDpr`).
6. Critical legibility elements — lock ring, threat telegraphs, HUD priority ladder —
   are **never** disabled by a tier. Only their visual richness changes. Cloud and
   weather density must be placed/clipped so they never occlude the reticle, lock
   ring or a threat telegraph, even at `high` `cloudCount`.
7. Texture anisotropy is clamped to the renderer maximum (16) via `tuneTexture`;
   imported GLB materials are normalised through `upgradeModelMaterials`.
8. Tone mapping (ACES Filmic, exposure 1.06, sRGB output) is applied once at renderer
   setup and is identical across tiers.
9. Changing tier at runtime takes effect on the next render without recreating the
   scene graph or canvas.

### States and Transitions

| Setting | Condition | Resolved tier |
|---|---|---|
| `auto` | coarse pointer AND (`deviceMemory < 4` OR `hardwareConcurrency < 6`) | `low` |
| `auto` | coarse pointer AND capable | `medium` |
| `auto` | desktop AND `deviceMemory >= 4` | `medium` |
| `auto` | desktop AND `deviceMemory < 4` | `low` |
| `low` | explicit | `low` |
| `medium` | explicit | `medium` |
| `high` | explicit | `high` |

Tier changes are idempotent and may occur at any time; no game-state transition is
required.

### Interactions with Other Systems

- **Game store**: owns the persisted `quality` setting; this system only reads it.
- **Scene / City / Weather / SkyDome**: read the resolved tier to choose shadows,
  clouds, environment resolution and far-city detail.
- **Post-processing stack**: reads `postFx`, `ao` and `bloom` from the bundle.
- **HUD Priority Ladder**: reads the tier to choose presentation, but never hides
  critical signals.
- **Tutorial & Accessibility**: may expose the setting in the options panel.
- **Renderer setup**: applies tone mapping once, independent of tier.
- **Texture/model utilities**: `tuneTexture` clamps anisotropy; `upgradeModelMaterials`
  normalises imported GLB materials to the active lighting model.

## Formulas

- `resolveTier(q) = q ∈ {low, medium, high} ? q : detectTier()`
- `detectTier()` per the States table above; returns `medium` when `window` is undefined.
- `pixelGranularity(size, dpr) = max(1, round(clamp(size, 1, 3) × max(1, dpr)))`
- `effectiveDpr(q, pixelArt, pixelSize) = pixelArt && !tier.postFx
  ? min(tier.maxDpr, 1 / pixelGranularity(pixelSize, 1)) : tier.maxDpr`
- `tuneTexture(tex, a) = min(a, 16)` (Three.js clamps again at upload)
- `maxDpr(q) = resolveTier(q).maxDpr`

Tier baselines: `low = { shadowMap:0, envResolution:64, postFx:false, ao:false,
maxDpr:0.75, anisotropy:4, shadowRadius:1, cloudCount:0, bloom:null }`;
`medium = { 1024, 128, true, false, 1.25, 8, 1.5, 1, { intensity:0.9, threshold:0.6 } }`;
`high = { 2048, 512, true, true, 1.5, 16, 3, 3, { intensity:1.05, threshold:0.62 } }`.

## Edge Cases

- **SSR / no `window`**: `detectTier()` returns `medium`.
- **Missing `deviceMemory` / `hardwareConcurrency`**: assume `8` / `4`.
- **Coarse pointer on a powerful desktop**: `auto` still caps at `medium`.
- **Manual `high` on a weak device**: allowed; no automatic downgrade, so visual
  state never shifts unexpectedly mid-fight. Runtime FPS-based downgrade is
  explicitly **out of scope** for this version of the system.
- **Invalid `pixelSize`**: falls back to `2`.
- **Renderer max anisotropy below requested**: clamped at upload.
- **Tier changed mid-mission**: no scene rebuild; shadows and post stack reconfigure.
- **WebGL fallback page**: quality settings ignored; static fallback rendered.

## Dependencies

**Upstream:** none (foundation).

**Downstream (hard):** HUD Priority Ladder, Tutorial & Accessibility, and all
visual systems (Scene, City, Weather, SkyDome, post-processing stack). Each must read
the single tier hook rather than implementing its own quality logic.

## Tuning Knobs

| Knob | low | medium | high | Extreme risk |
|---|---|---|---|---|
| `shadowMap` | 0 | 1024 | 2048 | High costs VRAM; 0 removes contact cues |
| `envResolution` | 64 | 128 | 512 | Low kills metal reflections |
| `maxDpr` | 0.75 | 1.25 | 1.5 | High overheats mobile GPUs |
| `anisotropy` | 4 | 8 | 16 | Low blurs grazed facades |
| `cloudCount` | 0 | 1 | 3 | High hides distant threats |
| `bloom.intensity` | — | 0.9 | 1.05 | High washes out telegraphs |
| `ao` | false | false | true | AO can darken reticle-adjacent pixels |

## Visual/Audio Requirements

- No audio changes; tier affects rendering only.
- Every tier must retain: sun/sky gradient, skyline silhouettes, reticle, lock ring,
  threat telegraphs and HUD priority signals.
- Low tier may drop clouds, AO, bloom and high-resolution shadows, but not city
  detail that communicates threat (burning rooftops, dragon pips).

## UI Requirements

- Settings panel offers `Auto / Low / Medium / High` with one-line descriptions.
- When `Auto` is selected, show the currently resolved tier as read-only text.
- Changes apply instantly and persist to `ddQuality`; no "Apply" button.
- No quality setting is exposed during a mission pause (prevents accidental DPR
  changes mid-fight).

## Acceptance Criteria

- `detectTier()` never returns `high`.
- All four settings resolve to a valid tier bundle.
- `effectiveDpr('low', true, 2)` equals `0.5` (capped by `maxDpr 0.75`).
- Low tier has no EffectComposer, bloom or AO.
- QA captures at missions 1, 8 and 15 in all tiers show reticle, lock ring and
  telegraphs unobstructed, with no page errors.
- Switching tier mid-mission does not recreate the canvas or scene graph, and any
  texture reallocation is bounded (no full texture-cache rebuild).
- Texture anisotropy never exceeds 16.
- Tone-mapping settings are identical in all tiers.
- WebGL fallback renders without reading quality settings.

## Open Questions

- ~~Should manual `high` auto-downgrade after sustained low FPS?~~ **Resolved:** out
  of scope; manual choices are respected. Revisit only if playtesting demands it.
- Should `auto` consider the GPU renderer string? *(technical-director)*
- Expose per-feature toggles (AO/bloom) or presets only? *(ux-designer)*
- What is the touch/mobile tier policy for the coarse-pointer branch? *(ux-designer)*
