# Neotix / Windland city integration

> Date: 2026-11-27. Reference: `https://windland-neotix.vercel.app/`
> (Three.js cartoon city by Anderson Mancini / Neotix; source city model
> "Isometric Cityscape" by Plummeraptor on BlendSwap, CC-BY).

## Scope

The reference city was **not imported**. No third-party GLB, texture or shader
from that site ships in this game. Instead, its building vocabulary was rebuilt
with our own procedural geometry so licensing stays clean and the destructible
city keeps working.

## What was implemented

1. **Building archetypes** (`City.jsx` `BuildingMass`, shapes 9/10/11)
   - shape 9: banded cylindrical drum with alternating reveal/accent hoops
   - shape 10: striped rectangular slab with stacked bands and a vertical accent
   - shape 11: low-rise block with a bright roof cap and service box
   - `CityDetail.jsx` includes the new shapes in its roof-detail pass.
2. **Neotix theme, pixel-art only** (`neotixTheme.js`)
   - Bright flat wall/accents (`#e0f2fe`, `#fae8ff`, `#fef3c7`, `#cffafe`, …)
     replace region palettes only when `pixelArt === true`.
   - Realistic mode keeps the existing region palettes and PBR facades, so the
     semi-realistic warbirds/dragons remain visually coherent.
   - `City`/`FarCity` memo keys include `pixelArt` so toggling re-generates the
     themed lists; all existing avenue/street helpers are untouched.
3. **Outer-city set dressing** (`OuterSetDressing.jsx`)
   - instanced wind turbines with animated blades
   - instanced low-poly pine clusters
   - one animated ferris wheel (merged rim + instanced spokes/gondolas)
   - one flat pond with a bank ring
   - placed on a separate seeded pass using `regionConfig`, avenue clearances
     and far-tower footprints. Counts scale with `QUALITY_TIERS`:
     6/12/18 turbines and 150/220/300 pines.
   - Decorative only: never added to `gameRef.buildings`, `farBuildings`,
     `farGrid` or `farCityGrid`; `raycast` disabled.
   - Region-tinted in realistic mode, flat Neotix colours in pixel mode.

## Civic plaza fix (empty centres)

Nine layouts (`diagonal-avenue`, `twin-centers`, `canyon-corridor`,
`frozen-river`, `industrial-yard`, `radial-night`, `refinery`, `megacity`,
`breach-ruins`) strip every ring cell around the core, leaving only the control
tower in a void. `City.jsx` now detects them via `districtGap(layout, 0, 0)` and
adds a decorative paved plaza with low kiosks, planters and a lit dais/bollard
ring at the tower. No `rng()` calls were added to the generation loop, so
destructible-building counts, fire targets and avenue geometry are unchanged.

## Constraints / known limitations

- The inner core remains a destructible grid; themed archetypes are visual
  variants only. They cannot burn/collapse differently from other buildings.
- Decorative props do not block lasers or dragon paths and cannot be damaged.
- Set dressing sits outside the destructible core and inside the coastline
  (210–450 m from the city centre); it can overlap the outer skyline visually
  at some camera angles but is filtered against tower footprints.
- Attribution: the inspiration is credited here; no CC-BY asset is redistributed.

## Validation

- `npm test`: 114/114; `npm run build`: pass.
- Headless Chrome, pixel ON and OFF, at 1440×900: no page/runtime errors;
  instanced turbine/pine/wheel meshes present with expected counts; no page
  scroll. Unit tests for avenue geometry remain green.
