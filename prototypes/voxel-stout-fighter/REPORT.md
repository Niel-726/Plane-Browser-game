# Prototype Report: Voxel Stout Fighter

**Date:** 2026-11-23
**Directory:** `prototypes/voxel-stout-fighter/`
**Files:** `index.html` (model + harness), `capture.mjs` (headless measurement), `renders/` (captures)

---

## Hypothesis

An "ultra-dense micro-voxel" WWII single-engine fighter can serve as the player's
aircraft in Dragon Defense. The brief specifies thousands of uniform cubes, crisp
stepped edges, cobalt fuselage, crimson cowling, white wing stripes, tinted canopy,
wing guns and cyan rear thrusters.

The question worth testing is not whether that looks good as a hero image. It is
whether the voxel language survives the two conditions the game imposes:

1. The plane occupies roughly **48–200 px** on screen during flight.
2. It must separate from a **`#87b5e5` sky** and must not be confused with **cyan HUD
   accents** in the same hue family.

Expected failure mode: micro-voxels are a high-frequency signal, so at gameplay scale
they either disappear into noise or shimmer.

---

## Approach

**The image-generation route failed and was replaced.** Two renders were attempted
with the exact prompt (hero, plus a four-view turnaround). Both returned
`Insufficient balance` from the image provider, not a prompt or content error. No
credits were available, so no painted render exists.

Substituting a procedural voxel model turned out to be the better experiment anyway:
a painted 8k render would have measured nothing about on-screen behaviour.

What was built:

- **`index.html`** — a self-contained voxel modeller and legibility harness. No imports
  from production source, no dependencies, runs from `file://`.
  - ~170 lines of model code: elliptical fuselage, tapered wings with swept tips,
    tailplane, vertical fin, tinted canopy, wing-root fairing, two gun barrels,
    two cyan thrusters, crimson nose, white identification stripe.
  - Isometric 45° azimuth / 35° elevation projection, matching the brief's
    "35-degree elevation".
  - Visible-surface extraction (855 of 1,075 voxels) and three shaded faces per
    surface voxel, painter-sorted by depth → **796 polygons**.
  - Per-face shading: top 1.18×, `+z` 0.82×, `+x` 0.62×, approximating upper-left
    golden-hour light.
  - Rendered at **1024 px** master, then downscaled to 48 / 64 / 96 / 128 / 180 / 256.
- **`capture.mjs`** — drives headless Chrome through the project's existing
  `puppeteer-core`, loads the page, reads `window.__metrics`, and screenshots each
  section into `renders/`.

Measurements are computed from actual pixel data (`getImageData`), not estimated.

**Shortcuts taken:** no GLB export, no lighting model beyond per-face multipliers, no
ambient occlusion, no prop animation, no LOD system, no in-engine integration.

---

## Result

**The coarse voxel silhouette reads. The micro-voxel density does not exist at
gameplay scale.**

Observed in `renders/zoom.png` (48 and 64 px, 6× nearest-neighbour so nothing is
hidden by smoothing):

- At **48 px** the aircraft is still identifiable: blue body, red nose, white stripe,
  green canopy, wing cross. Recognition comes almost entirely from the **red nose and
  white stripes**, not from the voxel detail.
- At **64 px** the plane is unambiguous. Individual voxels are ~1.25 px wide; stepped
  edges are visible but read as a deliberate style rather than noise.
- At **180–256 px** (`renders/ladder.png`) the model reads as chunky block-art.
  It does **not** read as "ultra-dense micro-voxel" — it has roughly one voxel per
  visible feature.

The decisive number: the model's **51-voxel wingspan maps to 64 px**, which is
**1.25 px per voxel** at gameplay size. The brief asks for "thousands of tiny
uniform cubes" — a 10× denser fuselage would put **~0.12 px per voxel** at 64 px.
A voxel smaller than a tenth of a pixel carries no shape information; it can only
alias. So the requested micro-voxel aesthetic is physically unrepresentable at
flight scale. It is a hero/hangar-scale look only.

In `renders/mock.png` (16:9, plane at 19% width, production HUD colours):

- Cobalt does **not** separate strongly from the `#87b5e5` sky by hue — value contrast
  and the white stripe do the work.
- The cyan thrusters are nearly invisible against cyan HUD bars and read as UI
  furniture when they do show.
- The white wing stripe is the single most reliable identification cue.

---

## Metrics

Measured on the 1024 px master, downscaled with high-quality smoothing.

| Size | Opaque px | Coverage | White stripe px | Stripe as % of plane | Edge energy | Colours\* |
|------|-----------|----------|-----------------|----------------------|-------------|-----------|
| 48 px | 580 | 25.2% | 28 | 4.8% | 0.0473 | 172 |
| 64 px | 968 | 23.6% | 45 | 4.6% | 0.0437 | 174 |
| 96 px | 2,144 | 23.3% | 102 | 4.8% | 0.0311 | 248 |
| 128 px | 3,688 | 22.5% | 176 | 4.8% | 0.0249 | 235 |
| 180 px | 7,268 | 22.4% | 353 | 4.9% | 0.0181 | 304 |
| 256 px | 14,412 | 22.0% | 700 | 4.9% | 0.0131 | 290 |

\* Colour counts are inflated by antialiasing from the smooth downscale and should not
be read as palette size. The metric is reported for completeness, not used in the
verdict.

Derived findings:

- **The stripe is scale-invariant** — 4.6–4.9% of the aircraft at every size. It
  survives because its area scales linearly, so it is a dependable identity mark at
  48 px. This is the strongest positive result.
- **Edge energy rises 3.6×** from 256 px (0.0131) to 48 px (0.0473). That is the
  shimmer signal: the same plane, but a much larger share of its pixels are edges.
  At 48 px the aircraft is mostly edge.
- **Silhouette coverage is stable** at 22–25%, confirming the model is fitted rather
  than clipped at every size.

Model data: 1,075 voxels, 855 surface voxels, 796 rendered polygons, 51-voxel
wingspan, 33-voxel length.

---

## Recommendation: PROCEED (conditional)

Proceed with voxel as the **hangar and hero-shot** language for the Stout, and with a
deliberately **coarser voxel LOD during flight**. The experiment supports the look but
refutes one specific claim in the brief: "ultra-dense micro-voxels, thousands of
uniform cubes" cannot be the in-flight representation, because at 48–64 px a voxel
smaller than ~1 px carries no shape. The positive evidence is the 48 px result — a
1,075-voxel model with a white stripe and red nose is still unmistakably an aircraft,
and the stripe holds a constant ~4.8% of the silhouette at every size. The negative
evidence is the density arithmetic and the 3.6× edge-energy spike. Treat micro-voxels
as a close-up asset, not a gameplay asset.

---

## If Proceeding

**Asset strategy**

- **Two-tier model, one design.** One source model in MagicaVoxel; export LOD0
  (hero, thousands of voxels) and LOD1 (flight, 1–2 px per voxel, ~800–1,500 voxels).
  The prototype's 1,075-voxel model is already a credible LOD1.
- **Silhouette-first design.** Wingspan-to-length and the wing cross must read before
  any surface detail. Validate every design change at 64 px, not at 1024 px.
- **Protect the identity cues.** White stripe (~5% of silhouette area) and crimson
  nose. Do not let either be removed for style.
- **Re-colour the thrusters.** Cyan collides with every HUD accent. Move them to a
  hue the HUD does not own, or restrict them to the hangar.

**Technical requirements**

- Voxel GLB must be **merged/greedy-meshed**, not one mesh per cube. 100k voxels as
  individual boxes is ~1.2M triangles and will not hold 60 fps on a browser target.
  Surface-only extraction (as done here: 1,075 → 796 polygons) is the required
  starting point.
- No runtime voxelisation. Author in MagicaVoxel, export, decimate.
- Two WebGL contexts already exist in the hangar (root canvas + preview). Do not add
  a third for a voxel turntable.
- Budget check needed: the current `dist/` is ~130.8 MB, dominated by three GLBs.

**Scope adjustment from the original design**

- The "ultra-dense" hero look applies to the hangar preview, store art, and close
  camera modes only. Flight uses LOD1.
- Wing stripes must be authored into the voxel colours, not applied as a decal
  texture, or they will not survive the merge.

**Estimated production effort:** M–L. Modelling and LOD export is a few days;
the greedy-meshing pipeline and LOD switching are the real work.

---

## Lessons Learned

- **A painted render would have been misleading.** The 48 px test is the only result
  that matters, and it required a real model. Any future art-direction prototype for
  this project should render at gameplay scale first.
- **Constant-area features survive downscale.** The stripe held 4.6–4.9% at every
  size. This is a reusable principle for aircraft liveries: identify with area, not
  with fine detail.
- **Value contrast, not hue, carries the cobalt plane against the blue sky.** The
  palette needs an explicit value step between fuselage and sky.
- **The prototype measurement harness is reusable** for evaluating any future
  aircraft or dragon design at gameplay scale: `node capture.mjs` prints JSON and
  writes captures.
- **Image generation is currently unavailable** (no credits). All future visual
  prototyping must either be procedural, use existing assets, or wait for billing to
  be restored.

---

## Reproduce

```
node prototypes/voxel-stout-fighter/capture.mjs
```

Opens the harness in headless Chrome, prints the metrics JSON, and writes
`renders/{ladder,mock,zoom,density,full}.png`. Open `index.html` directly for the
interactive version.
