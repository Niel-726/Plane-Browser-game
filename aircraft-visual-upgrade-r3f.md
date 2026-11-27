# Aircraft Visual Upgrade Plan — R3F (replaces the Unity plan)

> **Scope:** plane art only. This document supersedes `aircraft-visual-upgrade-plan.md`.
> No Unity work, no flight/camera code from the reference repo. Runtime target is
> the existing React 19 + Three.js / React Three Fiber stack.

## Reference: what the R3F-takes-flight repo actually contributes

Source: `https://github.com/Domenicobrz/R3F-takes-flight` (plane art in `src/Airplane.jsx`, `src/App.jsx`, `credits.txt`, `public/assets/models/airplane.glb`).

Its airplane model is a Sketchfab **"Vintage Toy Airplane"** — we do **not** use that model.
The useful part is its *art recipe*:

| Element | Reference implementation | What to borrow |
|---------|--------------------------|----------------|
| Mesh | glTF → `gltfjsx` component, 3 meshes (`supports`, `chassis`, `helix`) | Load exported warbirds through `useGLTF`; keep rig parts addressable for propeller/surfaces |
| Materials | `KHR_materials_clearcoat`; baseColor JPEG + metallicRoughness PNG + clearcoat mask; `metallicFactor: 0`, `roughness: 0.82`, no normal maps | Layered paint/clearcoat + roughness variation instead of flat color |
| Lighting | HDR equirect `envmap.hdr` via drei `<Environment>`, warm `directionalLight` `#f3d29a` @ 2 with 1024² shadows | Image-based reflections + warm key light, not a uniform studio white |
| Presentation | custom radial `MotionBlur` effect + `HueSaturation` (-0.15 hue, +0.1 sat) | Speed-linked blur and subtle warm grade, tied to boost state |

The repo's plane looks "finished" because of **IBL + clearcoat + warm key + grading**,
not because of polygon count. Our aircraft already have sculpted beveled geometry;
the missing piece is this surface/presentation layer.

## Constraints

1. Keep the existing 5 airframes, upgrade state, and procedural-first renderer.
2. Keep the pixel-art toggle. Pixel ON stays crisp/chunky; realistic PBR is used **only** when pixel art is OFF.
3. No external asset fetches at runtime. The reference repo's HDR/JPEG/GLB must not be downloaded into the game.
4. Preserve 60 FPS tier budgets from `src/game/quality.js`; aircraft art scales with `QUALITY_TIERS`.

## Phase 1 — Materials & reflections (first slice, implemented)

- Split material props by presentation mode in `src/game/AircraftModel.jsx`:
  - Pixel ON: camo/vintage-camo base, roughness floor 0.35, normal strength 1.6, low env intensity.
  - Pixel OFF: brushed panel base map, lower roughness floor, softer normal, higher metalness and env intensity; clearcoat on painted fuselage/wings/cowling only.
- Cache the extra normal/roughness map variants (`normalFrom` / `roughnessFrom` are already cached by key in `src/game/textures.js`).
- Canopy stays `meshPhysicalMaterial`; in realistic mode raise reflection and add a trace of iridescence.
- Keep the existing procedural `<Environment>` in `Scene.jsx` as the IBL source (no external HDR).
- Imported GLB A/B path (`?glb=1`) gets the same env/roughness upgrade through `upgradeModelMaterials`.

## Phase 2 — Surface detail (implemented)

- `aircraftLiveryTexture(id)` in `textures.js` generates a **distinct paint sheet for each of the five warbirds** on canvas: Sparrow olive/cream, Falcon silver/blue, Hurricane green/tan camo, Corsair navy/grey, Tempest violet/magenta — each with 1–2px rivets, panel chamfers, access hatches and service staining. `panelTexture()` is untouched because `City.jsx` shares it. Derived normal/roughness maps are cached by key; anisotropy follows `useQualityTier()`.
- AI image generation was attempted via the image tool but is unavailable on this account (`Insufficient balance / pay-as-you-go`). No external images were bundled; the art is generated locally at runtime instead. Generated PNGs can still be dropped in later without changing the material code path if credits are added.
- Canopy gets opaque metal rails/hoops, the cowling gets soot staining, and the fuselage gets small inset access hatches — all realistic mode only, gated off when pixel art is ON.
- `propBlurTexture()` + a radial disc under `propRef` fades in with `gameRef.throttle` via `useFrame` (no React re-render). Skipped in pixel mode, low tier and `reduceMotion`.

## Phase 3 — Light & camera-linked grade (implemented)

- `Plane.jsx` now parents a warm `#f3d29a` rim `pointLight` to the visual group; intensity 0 in pixel/low mode, 0.7 medium, 1.3 high. No shadows, so no extra shadow-map pass.
- `FlightGrade.jsx` adds a `RadialBlurEffect` (`EffectAttribute.CONVOLUTION`) and a damped `HueSaturation` pass inside the existing `<EffectComposer>`. Strength/hue/saturation are driven by `gameRef.boosting` in `useFrame`/`update()`; idle is a true no-op so snow and city silhouettes retain their colour.
- Both effects are skipped when pixel art is ON, `reduceMotion` is set, or the tier has no post-FX. No second composer was introduced.

## Phase 4 — Asset pipeline (scaffold implemented; source art pending)

- `aircraftAssets.js` is the per-airframe registry (`lod0`/`lod1` URLs, currently `null`). `AircraftRenderer.jsx` falls back to the sculpted procedural airframe until a slot is filled; `?lod=1` opts into the PBR chain for isolated validation.
- When art is authored: export `aircraft_00_sparrow_lod0.glb` / `_lod1.glb` from Blender (FBX/glTF, Y-up, applied transform), bake `{name}_BaseColor.png` (sRGB 2K), `_ORM.png` (linear 2K: R=AO, G=Roughness, B=Metallic), `_Normal.png` (OpenGL, 2K), `_Clearcoat.png` (1K). Tri budgets: LOD0 ≤25k, LOD1 ≤8k; LOD2 is procedural.
- Generate components with `npx gltfjsx@6 public/models/aircraft/sparrow_lod0.glb`, then fill the registry. `PbrLevel` clones with `SkeletonUtils`, normalises scale/rotation to the procedural airframe and calls `upgradeModelMaterials`; drei `<Detailed distances={[0, 26, 70]}>` handles switching. Only one level owns the shared control-surface refs; PBR levels clear them on mount.
- Never bundle the reference repo's toy model or its flight code. Actual GLB authoring is an external art task — no 3D source files were generated here.

## Phase 5 — Validation

- `npm test` and `npm run build` must pass.
- Screenshot checks at 1440×900, 1024×768, 390×844 with pixel art **ON and OFF**.
- Compare against dragons in the same frame: aircraft should read as assembled metal machines, not smooth toys.
- Frame time stays within the existing quality-tier DPR/shadow budget; no new network requests.

## Phase 5 — Validation (completed 2026-11-27)

- `npm test`: 114/114 pass. `npm run build`: pass (only pre-existing CSS/chunk warnings).
- Headless Chrome at 1440×900, 1024×768, 390×844, pixel ON and OFF: no page errors, no page scroll/clipping; `?lod=1` falls back cleanly with no GLBs present.
- Material audit: pixel mode = 87 standard materials / 0 clearcoat; realistic mode = 25 physical materials with clearcoat / 87 env-lit materials.
- No new runtime fetches were introduced (the observed Google Fonts/drei cloud requests and `favicon.ico` 404 predate this work).
- No new per-frame React renders were added: prop blur, blur strength and grade are all uniform/material updates in `useFrame`.

## Status

- [x] Phase 1 — mode-split materials, clearcoat, IBL intensity, GLB material upgrade
- [x] Phase 2 — surface detail
- [x] Phase 3 — light & grade
- [x] Phase 4 — LOD/asset pipeline scaffold (GLB art itself pending external production)
- [x] Phase 5 — validation sign-off
