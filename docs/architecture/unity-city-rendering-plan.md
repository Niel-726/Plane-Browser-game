# Unity City Rendering & Performance Plan

> **Status**: Draft — under review
> **Created**: 2026-11-26
> **Engine**: Unity 6000.6.10f1 (Unity 6.6)
> **Pipeline**: URP (recommended, matches the pinned project). HDRP upgrade path noted where relevant.
> **Target**: PC, 1080p / 60 fps (16.67 ms frame budget)
> **Scope**: outer city (skyline, coastline, ocean, mountains, sky) and inner city (destructible core, roofs, streets, damage/rubble)

---

## 1. Objectives and constraints

Maximise perceived fidelity while staying inside a hard real-time budget. The game is
an arcade flight-combat title: the city must read instantly at altitude, and combat
feedback (damage, fire, beacons) must never be lost in visual noise. Everything below
is subordinate to that silhouette-first principle.

**Frame budget (1080p/60)**

| Budget | Target |
|---|---|
| CPU main thread | ≤ 5 ms |
| Render thread | ≤ 3 ms |
| GPU | ≤ 12 ms |
| Total | ≤ 16.67 ms |
| Draw calls | ≤ 180 opaque + ≤ 40 transparent (stretch ≤ 1500 with instancing, but aim low) |
| Visible triangles | ≤ 350k (core ≤ 180k, skyline ≤ 40k, terrain/water ≤ 20k, VFX ≤ 30k, rubble ≤ 20k) |
| Materials | ≤ 12 master, ≤ 30 instances, zero unique per-building materials |
| Textures | 1 × 1024 atlas (colour+mask), 1 × 512 decal atlas, ≤ 256 cube probes, ≤ 24 MB GPU textures |
| VRAM | ≤ 1.5 GB (textures ≤ 900 MB, meshes ≤ 250 MB, RT ≤ 250 MB, shadows ≤ 100 MB) |
| FPS gate | 60 fps sustained with all fires active |

**Pipeline choice**: URP is recommended — it is already pinned in `OPENCODE.md`, supports
GPU instancing + SRP Batcher + Render Graph, and scales to console/mobile. HDRP is a
viable high-end upgrade for path-traced lighting and SSR, but doubles the lighting and
memory budget and is not required for the pixel-art-stylised presentation.

---

## 2. Current state and critical findings

The workspace contains only the standalone prototype (`UnityCityDestruction/Assets/Scripts/`),
not a full Unity project with scenes or prefabs. Relevant files:

- `IslandCityGenerator.cs` — 64×64 grid, 12 m cells, procedural primitives, cached materials
- `CityVisualPalette.cs` — cached URP-Lit materials, 128×128 procedural facade texture, shared cone mesh
- `Building.cs` — HP, damage tint, rubble swap

**P0 defects to fix before adding fidelity:**

1. **Damage bleeds across buildings.** `Building.ApplyDamageTint()` mutates materials from
   the shared `CityVisualPalette` cache. Every building with the same material key turns
   scorched when one is hit. Fix: `MaterialPropertyBlock` with `_BaseColor` + `_DamageAmount`
   on per-renderer overrides; never touch shared materials.
2. **Material explosion.** `Facade(tint, floors)` caches one material per tint/floor
   combination — hundreds of materials in a full city. Replace with one facade master
   material and per-instance `_Tint`, `_Floors`, `_FacadeIndex`.
3. **CPU texture copy retained.** `FacadeTexture().Apply(true)` keeps a CPU copy; use
   `Apply(true, true)` to discard it.
4. **Stripped shader fallback.** `Shader.Find("Standard")` is stripped in URP builds.
   Use a serialized shader reference / Always Included Shaders.
5. **No scenes/prefabs.** Sample scenes and prefab library must be authored as part of the
   plan (blueprints in §5–6, §8).

---

## 3. Prioritised implementation plan

### P0 — Foundation (do first, unblocks everything)
| Task | Where | Acceptance |
|---|---|---|
| Configure URP asset for 1080p/60 (§4) | Project Settings / URP asset | Profiler shows CPU ≤5 ms, GPU ≤12 ms on reference scene |
| Replace damage mutation with `MaterialPropertyBlock` | `Building.cs` | Hitting one building does not change any other building; batching preserved |
| Consolidate facade materials to one master + instanced properties | `CityVisualPalette.cs` | <12 master materials; SRP Batcher batch count drops |
| Define silhouette tiers (landmark / core / outer) | Art direction + generator | Each tier identifiable at 25 % screen scale by outline alone |
| Set up two-tier representation (real core / instanced outer) | `IslandCityGenerator.cs` | Outer skyline renders in one indirect draw per mesh/material family |

### P1 — Fidelity within budget
| Task | Acceptance |
|---|---|
| 1024² facade/decal atlas with `Texture2DArray` modules | One atlas + one 512² decal atlas; BC7/ASTC; mips; aniso 8 |
| Baked Indirect lighting + Adaptive Probe Volumes in core | Moving dragon receives warmed bounce; no realtime GI cost |
| LODGroups on core buildings (60/140/260 m) | Roof outline survives every LOD; no height pop |
| One pooled VFX Graph for fire/smoke | ≤16 emitters, ≤120 live particles, shadows off |
| Distance/height-tier culling per 16 m cell | No visible pop; frustum + tier cull only |

### P2 — Advanced look
| Task | Acceptance |
|---|---|
| Shader Graph facade (world-space UV, hash windows, damage mask) | ≤2 shader variants; no per-building material instances |
| Shader Graph wet asphalt (smoothness noise, probe reflection, depth fade) | Opaque, no SSR (URP has none); puddles read at grazing angles |
| Decal quads for scorch/cracks/impact rings | Pooled renderer layer, ≤64 visible |
| 8-angle impostor atlas beyond ~450 m | Skyline silhouette unchanged from 450→620 m |

### P3 — Scale
| Task | Acceptance |
|---|---|
| Addressables: core resident, outer rings streamed by camera distance | No hitch on mission start; memory snapshot flat |
| Pool rubble and VFX | No allocation spike during sustained combat |

### P4 — Verification
Profiler + RenderDoc + Memory Profiler gates (§10–12).

---

## 4. URP settings (Unity 6.6)

Set once at startup / in the URP asset. Field names below are the Inspector labels.

| Setting | Value | Rationale |
|---|---|---|
| `Render Scale` (`renderScale`) | 1.0; only if GPU-bound → 0.85 + `Upscaling Filter = FSR 1.0` | Preserve 1080p crispness by default |
| `HDR` (`supportsHDR`) | On, `HDR Color Buffer Precision = R11G11B10` | Bloom/emissive without full 16-bit cost |
| `MSAA` | 4× at 1.0; 1× when upscaling | Cheap edge quality |
| `SRP Batcher` | On | Many unique-but-shared materials |
| `Depth Texture` (`supportsCameraDepthTexture`) | On; `Opaque Texture` off | Needed for depth fade/decals |
| `Depth Priming Mode` | Auto | Reduces overdraw |
| `Rendering Path` | Forward+ | Up to 8 additional lights per object |
| `Additional Lights > Per Object Limit` | 8 | Predictable lighting cost |
| `Shadows > Shadow Distance` | 150 m | Only near city/player casts |
| `Shadow Cascades` / `Cascade Split Lambda` | 4 / 0.7 | Even near-cascade resolution |
| `Additional Lights Shadowmap Resolution` | 1024 | Cheap local shadows |
| `GPU Resident Drawer` / `GPU Occlusion Culling` | Off until profiled | Opt-in only |
| `Post Processing` | On; Volume: ACES, Bloom threshold 1.1, Color Adjustments, Vignette | Cinematic pass, one composer |
| Custom render passes | **Render Graph** (`RecordRenderGraph`) | URP Compatibility Mode removed in 6.4 |

**Unity 6.6 pitfalls** (from `docs/engine-reference/unity/`): dynamic batching is removed —
use SRP Batcher/instancing/static batching; Progressive CPU Lightmapper is deprecated —
use the Unity Compute Light Baker or Progressive GPU Lightmapper; `EntityId` belongs to
Entities 1.x and is not for standard GameObjects; meshes needing CPU readback must set
**Read/Write** explicitly; shader graph reflection probe node is deprecated in 6.5 — use
a Custom Function with `SHADERGRAPH_REFLECTION_PROBE(ViewDir, Normal, LOD)`.

**HDRP upgrade path**: keep all art modular and material-agnostic; swap the URP Lit master
shaders for HDRP Lit, enable SSR and path-traced reflections, raise VRAM budget to ~2.5 GB,
and re-profile. Do not use HDRP-only features (VT, SSR) in the URP version.

---

## 5. Sample scene blueprint — Outer City

`Assets/Scenes/OuterCityLab.unity` (authoring steps; no scene exists yet):

1. **Ground/island** — 768 m disc, simple mesh; 2 materials (sand, cliff). Cast Shadows off.
2. **Ocean** — single plane, opaque lit + reflection probe; no transparent overdraw beyond a thin foam ring.
3. **Skyline** — one `SkylineInstancer` GameObject per mesh/material family (box / cylinder / spire). Instance matrices from `IslandCityGenerator`'s lattice; `Enable GPU Instancing` on the material, no colliders, no LODGroup, Cast Shadows off. Beyond 450 m swap to 8-angle impostor cards from a baked atlas.
4. **Mountains / sky** — static L2 silhouettes, fog-only depth cue, no internal detail.
5. **Lighting** — Mixed directional sun, one sky reflection probe at the island centre, no realtime probe refresh.
6. **QA camera path** — a spline at 180 m altitude circling the island; record Profiler + RenderDoc at three distances (200 m, 450 m, 620 m).

**Verification**: skyline reads as a continuous silhouette at 620 m; no tower pops; one instanced draw per family; GPU < 12 ms.

---

## 6. Sample scene blueprint — Inner City

`Assets/Scenes/InnerCityLab.unity`:

1. **Core grid** — destructible buildings from the 20–26 m module grid; per-building `LODGroup` with thresholds 60 / 140 / 260 m, `Fade Mode = None`.
2. **Kit** — base/body tiers, roof caps, spires, rubble chunks, road tiles; shared pivot at footprint centre.
3. **Damage** — `Building` drives `_DamageAmount` via `MaterialPropertyBlock`; rubble is pooled, never instantiated during combat.
4. **Fire** — one VFX Graph asset, GPU simulation, exposed `Damage01`, `SendEvent` on destruction, ≤16 emitters.
5. **Lighting** — Adaptive Probe Volumes over the core, `LightProbeGroup` at 6–8 m elsewhere; baked Indirect, realtime shadows only within 60 m.
6. **Decals** — pooled quad layer for scorch/cracks, ≤64 visible.
7. **QA camera path** — low street flythrough plus 150 m overhead; fire all buildings simultaneously for the stress gate.

**Verification**: no damage bleed, roof silhouette intact at every LOD, 60 fps with all fires active.

---

## 7. Lighting strategy

- **Mode**: `Lighting > Mixed Lighting > Lighting Mode = Baked Indirect` (Shadowmask only if ≤4 shadow casters). Sun is Mixed; all other static lights baked.
- **Baker**: Unity Compute Light Baker (or Progressive GPU Lightmapper). No Enlighten, no Progressive CPU.
- **Probes**: URP Adaptive Probe Volumes in the core, `LightProbeGroup` 6–8 m elsewhere; reflection probes only at water/coast and glass landmark clusters, 64–128 px cubemaps, Box Projection, blend 10–20 m, never realtime refresh.
- **Mood**: late-golden key against cool blue shadow; warm emissive reserved for lit windows, beacons and damage so the eye follows combat.

---

## 8. Prefab library

| Prefab | Contents | Instancing |
|---|---|---|
| `PF_Building_Core` | LODGroup (4 levels), collider, `Building` component | SRP Batcher |
| `PF_Building_Roof_*` | tank, crown, antenna, garden | merged with body at LOD1 |
| `PF_Skyline_Box` / `Cylinder` / `Spire` | single mesh + instanced material | GPU instancing |
| `PF_RoadTile` / `PF_Kerb` | atlas UV, no collider | instanced |
| `PF_Impostor_Skyline` | 8-angle card atlas | instanced |
| `PF_RubbleChunk` | pooled, no collider | instanced |
| `PF_FireSmoke_VFX` | VFX Graph, GPU sim, 1 asset | shared |
| `PF_Decal_Quad` | pooled decal layer | instanced |

---

## 9. Optimisation checklist

- [ ] URP asset configured per §4; Render Graph used for every custom pass
- [ ] `MaterialPropertyBlock` for damage/tint; zero per-building material mutation
- [ ] One facade master material; instanced `_Tint`, `_Floors`, `_FacadeIndex`
- [ ] `Texture2DArray` facade modules; `Apply(true, true)` on generated textures
- [ ] Serialized shader reference instead of `Shader.Find("Standard")`
- [ ] Mesh Read/Write enabled only where CPU access is required
- [ ] LODGroups on core; impostors beyond 450 m; no shadow casting on skyline/roof gear/trees/rubble
- [ ] Frustum + distance/height-tier culling per 16 m cell
- [ ] One pooled VFX Graph for fire/smoke; decals pooled
- [ ] Addressables core resident, outer rings streamed
- [ ] Profiler markers for draws, batches, VFX; FrameTimingManager capture
- [ ] Memory Profiler snapshot before/after generation

**Drop order under load**: smoke cards → decals → roof gear → reflection probes → second shadow cascade → skyline tower count → facade emissive windows. **Never** drop silhouettes, landmarks or damage readability.

---

## 10. QA tests

| ID | Test | Pass condition |
|---|---|---|
| QA-01 | Hit one building, inspect neighbours | Only the hit building changes colour; batching unchanged |
| QA-02 | Fly 150 m overhead, all buildings burning | ≥60 fps, GPU ≤12 ms, no damage bleed |
| QA-03 | Skyline flythrough 200→620 m | No pop; one instanced draw per family |
| QA-04 | LOD transition 60/140/260 m | Roof outline preserved; no height jump |
| QA-05 | All fires active, VFX stress | ≤16 emitters, ≤120 particles, no allocation spike |
| QA-06 | Mission restart ×10 | VRAM flat; rubble/VFX pools reused |
| QA-07 | RenderDoc capture of core + skyline | Confirmed instanced draws, shadow map ≤150 m, no excessive overdraw |
| QA-08 | Memory Profiler pre/post generation | ≤1.5 GB VRAM, ≤24 MB textures |

---

## 11. Performance report template

| Metric | Budget | Measured (scene) | Status |
|---|---|---|---|
| CPU main | ≤5 ms | — | — |
| Render thread | ≤3 ms | — | — |
| GPU | ≤12 ms | — | — |
| FPS (all fires) | ≥60 | — | — |
| Draw calls | ≤220 | — | — |
| Batches | ≤300 | — | — |
| Visible tris | ≤350k | — | — |
| VRAM | ≤1.5 GB | — | — |
| Textures | ≤24 MB | — | — |

Record hardware, Unity version, URP asset settings, scene name, camera position and the
Profiler/RenderDoc snapshot file with each report.

---

## 12. Acceptance criteria

- Visual comparisons: before/after screenshots of both sample scenes at 200 m and 600 m;
  landmark, core and outer silhouettes remain distinguishable at 25 % screen scale.
- 1080p/60 sustained with every building burning; CPU/GPU/VRAM within §3 budgets.
- Zero damage bleed across buildings; no per-building unique materials.
- Documented reproduction steps for every QA test (camera path, mission id, fire count).

---

## 13. Risks and open questions

- **Risk:** impostor swaps can pop if angle atlas resolution is low — mitigate with 8 angles and cross-fade at distant thresholds.
- **Risk:** SRP Batcher and GPU instancing on the same material are mutually exclusive — keep separate material families.
- **Risk:** Adaptive Probe Volumes add bake time — bake overnight, version the lighting data.
- **Open:** should the outer skyline ever cast a stylised long shadow at sunset? Currently off for budget reasons.
- **Open:** HDRP path — decide only after URP budgets are met and if fidelity ceiling is reached.

---

## 14. Next steps

1. Approve this plan.
2. Land P0 fixes in `UnityCityDestruction` (damage MPB, material consolidation, shader reference).
3. Create a real Unity 6.6 project (or import the scripts into the existing pinned project) and author the two sample scenes.
4. Run QA-01–QA-08 and record the performance report.
5. Prototype the riskiest item (skyline impostors) before scaling to full content.
