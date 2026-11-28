# Aircraft Visual Upgrade Plan — Procedural Warbirds (Consolidated)

> **Status:** implemented in the React Three Fiber runtime. This document
> supersedes both the old Unity plan and the earlier R3F plan. The Unity
> document was never applicable to this project; the playable renderer is
> `three` + `@react-three/fiber` and all airframes are generated at runtime
> from code.

> **Goal:** every one of the five playable airframes reads as a single,
> coherent, historically recognisable aircraft at gameplay distance and in the
> hangar showroom — no disconnected panels, floating cubes, missing tail
> surfaces, pink/white material leaks, UV stretching, or z-fighting decals —
> while keeping the crisp stylised low-poly look and the existing gameplay
> contracts.

---

## 1. Runtime architecture

| File | Responsibility |
|------|----------------|
| `src/game/aircraftGeometry.js` | Cached geometry factories and shared station samplers. No React, no materials. |
| `src/game/AircraftBuilder.jsx` | Per-airframe specs, cached materials, and the `Fuselage` / `Canopy` / `DorsalSpine` / `Wing` / `Tail` / `LandingGear` / `Ordnance` / `Propulsion` / `BiplaneRig` assembly. |
| `src/game/AircraftModel.jsx` | One-line compatibility re-export of `AircraftBuilder.jsx`. |
| `src/game/textures.js` | Procedural livery sheets, normal/roughness/bump derivations, prop blur. |
| `src/game/quality.js` | Quality tiers, texture tuning, GLB material upgrades. |
| `src/game/Plane.jsx` | Control-surface refs, muzzle refs, gear/flight behaviour. |
| `src/game/PlanePreview.jsx` | Hangar showroom path using the same model. |

All airframes share one geometry cache and one material cache, keyed by
airframe, paint presentation and quality tier. Swapping aircraft never leaks a
second copy of a shared GPU resource.

### Geometry API

- `createAirfoilWing(key, { span, rootChord, tipChord, thickness, sweepBack,
  dihedralDeg, mirror, sections, tipRound, elliptical, twistDeg, uvScale,
  centered, cutout, gull })` — one lofted NACA section swept from root to tip.
  The root is at `x = 0` so mirrored halves meet inside the fuselage with no
  seam. `centered` builds a full-span surface (stabilisers, biplane top wing).
  `gull` bends the span at `breakT` with independent inner/outer dihedral.
  `cutout` notches only the trailing edge for a cockpit opening. Tips are
  capped and winding is probed and corrected automatically.
- `wingStation(wing, t)` — the single source of truth for chord, dihedral
  height, sweep offset, twist, thickness ratio and half-thickness. Every
  bolt-on (guns, gear, pylons, roundels, nav lenses) is placed through it.
- `continuousFuselage(key, spec)` — one Catmull-Rom-sampled `LatheGeometry`
  from tail tip to spinner seat. No stacked cowl/nose/tail domes.
- `fuselageRadiusAt(spec, z)` / `hullTopAt(spec, z)` — world-Z samplers used
  to seat canopies, spines, armor and exhausts with a deliberate 2–6 cm
  overlap.
- `createTailFin(key, { height, rootChord, tipChord, thickness })` — rounded,
  swept extruded fin/rudder profile. Root at `y = 0`, chord along Z.
- `canopyGeometry(key, { width, height, length, taper, rings, segments })` —
  teardrop glass shell, base at `y = 0`, length along Z.
- `spineGeometry(key, spec, { startZ, endZ, height, width, curve })` — dorsal
  fairing whose bottom edge follows the real hull top and whose width tapers
  into the fin. Used by razorback, turtle-deck and fillet airframes.
- Support factories: `twistedBlade`, `spinnerGeometry`, `pylonGeometry`,
  `navLensGeometry`, `cannonBarrel`, `bevelBox`.

### Non-negotiable assembly rules

1. Every attached part overlaps its parent by at least 2 cm, or is joined by a
   visible strut/fairing. No part may float.
2. Wings, stabilisers, elevators, ailerons, fins and rudders are continuous
   tapered airfoils. No rectangular wing-root boxes and no stepped slabs.
3. Details are seated on the sampled skin (`wingStation` / `hullTopAt`), not
   on hand-tuned offsets.
4. National markings and ordnance use dedicated materials. `mats.trim` (the
   player's UI accent) is never used for rockets, bombs, roundels or fin
   flashes.
5. Decals sit `0.005` above the surface with `polygonOffset` and never
   z-fight.

---

## 2. Materials and finishes

- High tier: `MeshPhysicalMaterial` paint with clearcoat (`0.28`, or `0.55`
  for the gloss Falcon), procedural livery map, roughness map, and a light
  normal map. Lower tier / pixel-art: `MeshStandardMaterial` with the pixel
  camo sheet and no normal/bump, so the retro look stays crisp.
- Glass: `MeshPhysicalMaterial` with `roughness: 0.15`, `metalness: 0.1`,
  `opacity: 0.75`, clearcoat `1`, IOR `1.5`, and transmission only on the
  highest tier. `depthWrite: false`.
- Exhausts: dark gunmetal stacks (`metalness: 0.8`, `roughness: 0.35`) with
  sooty openings and a transparent soot streak on the fuselage side. No
  glowing orange/red nose spheres.
- Insignia: dedicated blue/white/red materials with `polygonOffsetFactor: -4`,
  used for wing roundels, fuselage roundels and fin flashes.
- Ordnance: dedicated olive body + dark tip materials, independent of trim.
- Per-airframe paint overrides: Sparrow bare silver; Falcon obsidian/gunmetal
  (`metalness: 0.65`, `roughness: 0.28`); Hurricane RAF brown/green; Corsair
  deep navy `#10223a`; Tempest dark green / ocean grey. UI config colours are
  untouched.

---

## 3. Canopy, cockpit and spine standard

- Framed canopies use `canopyGeometry` plus painted metal arches, a
  longitudinal crown rail and, for greenhouse types, sill rails. Frames sit
  just outside the glass.
- The interior always includes a dark tub/floor, seat cushion, backrest,
  headrest and instrument panel. The seat is raised above the hull skin so it
  is visible through the glass or over the coaming.
- Open cockpits get a leather coaming ring, a dark opening disc, a framed
  windscreen, and a visible seat/headrest.
- Dorsal fairings are hull-following `spineGeometry` lofts, never a
  straight blade that floats above the tapering rear fuselage.

---

## 4. Empennage standard

- Every aircraft has a complete tail: vertical fin, hinged rudder, symmetrical
  horizontal stabiliser, two elevators, hinge line hardware, fin flash and a
  tailwheel or tail skid.
- The fin base is seated at the lowest hull height under its root chord minus
  `0.07`, so the rear fuselage taper can never leave a gap under the fin.
- The rudder overlaps the fin trailing edge by 5 cm. Elevators overlap the
  stabiliser trailing edge by 2 cm. Hinge blocks sit on both fin faces.
- Tail position is near the hull tail tip (`z ≈ 0.3 + fuselageLength × 0.9`),
  not at two-thirds of the fuselage.

---

## 5. Landing gear standard

Gear is modelled in the down position, complete and load-bearing:

- Chrome oleo upper, painted lower leg, drag link, two torque links.
- Axle, hub, tire sidewall, tread ring and (for the Sparrow) six spokes.
- Open bay door hinged at the wing skin, hanging inboard of the leg so it
  cannot clip the wheel.
- Sparrow uses a V-strut plus a tail skid; the other four use a single oleo
  plus a tailwheel with fork and tire.

---

## 6. Ordnance and markings

- Slim vertical pylons are embedded in the wing skin and in the store.
- Falcon drop tanks are part of the airframe; its missiles appear with the
  rocket upgrade. Corsair HVARs and Tempest RP-3s are upgrade-gated.
- Roundels are three concentric discs seated `0.005` above the sampled
  airfoil surface, normal-aligned to the local dihedral (including the gull
  outer panel). Fin flashes are planes on both fin faces.
- No store or marking may inherit the player's trim colour.

---

## 7. Per-airframe specification

| ID | Airframe | Required silhouette and details |
|----|----------|---------------------------------|
| 0 | **Sparrow Mk I** | One continuous full-span upper wing with a centre trailing-edge cutout; continuous lower wings; 4 interplane + 4 cabane struts; rigging wires; open cockpit with leather coaming, windscreen and headrest; radial cowl; 2-blade prop; V-strut gear with spoked wheels; tail skid; one MG per side. |
| 1 | **Falcon V2** | Continuous swept monoplane; conventional swept fin/rudder and stabilisers (no twin booms or ring artifacts); razorback spine; flush teardrop canopy; obsidian/gunmetal gloss finish; invasion stripes; symmetrical drop tanks on slim pylons plus upgrade missiles; 2 MGs per wing. |
| 2 | **Hawker Hurricane** | Thick wing roots blended into tapered outer panels; fabric-ribbed rear fuselage; tall curved fin; framed greenhouse canopy with high turtle-deck spine; 3-blade prop; streamlined ventral radiator; RAF brown/green camo and crisp roundels; 4 MGs per wing. |
| 3 | **F4U Corsair** | True continuous inverted gull wing; cowl flaps and wing-root oil-cooler intakes; aft teardrop canopy; tall rounded naval fin; deep navy `#10223a`; radial cowl; 3 guns per wing; HVAR rails. |
| 4 | **Tempest Mk.II** | Continuous elliptical laminar wing; 4 wing-embedded 20 mm cannons; blunt Centaurus cowl; 4-blade prop; frameless bubble canopy; dorsal fillet; clean RAF dark-green/ocean-grey camo; symmetric RP-3 rails. No pink/magenta leading-edge or rocket-tip artifacts. |

---

## 8. Gameplay contracts (must not drift)

- Gun socket counts remain **2 / 4 / 8 / 6 / 4** for
  Sparrow / Falcon / Hurricane / Corsair / Tempest.
- `Plane.jsx` refs remain valid: `propeller`, `propBlurDisc`,
  `elevRef`, `rudderRef`, `flapL`, `flapR`, `vortexL`, `vortexR`,
  `gunGlowMat`, `gunGlowRef`, `gunMuzzleRefs`.
- `userData` on the returned group: `propeller`, `propBlurDisc`,
  `muzzleSockets`, `upgradeMeshes` (`armorPlating`, `rocketPods`, `gun`,
  `engineBoosters`).
- Volley damage stays `2 × (gunDamage × upgrade multiplier) / socketCount`.
- The `?glb=1` A/B comparison path still falls back to the procedural model.
- The pixel-art toggle still swaps to the flat camo presentation.

---

## 9. Validation checklist

1. `npm test` — all suites pass (114/114 at time of writing).
2. `npm run build` — clean production build.
3. Headless Chrome, all five airframes:
   - zero console errors / WebGL warnings;
   - socket counts 2/4/8/6/4;
   - screenshots from side, front and 3/4 views;
   - no floating parts, white/pink blocks, missing fin/rudder/stabiliser,
     detached wheels, or z-fighting decals.
4. Hangar preview: each airframe loads without a gameplay ref array and still
   exposes named `muzzleSocket` nodes.
5. Swap all five aircraft twice: geometry/material caches plateau, no
   unbounded growth.

---

## 10. File map

- `src/game/aircraftGeometry.js` — geometry + station samplers.
- `src/game/AircraftBuilder.jsx` — specs, materials, assembly.
- `src/game/AircraftModel.jsx` — compatibility re-export.
- `src/game/textures.js` — livery and derived maps.
- `src/game/quality.js` — tiering and GLB material upgrade.
- `src/game/Plane.jsx`, `src/game/Scene.jsx`, `src/game/gameRef.js` — runtime
  integration.
- `docs/art/procedural-aircraft-v2.md` — implementation notes and validation
  record.
