# Procedural aircraft v2 — modular Three.js airframes

> Date: 2026-11-28. Scope: `src/game/aircraftGeometry.js`,
> `src/game/AircraftBuilder.jsx`, `src/game/AircraftModel.jsx`,
> `src/game/textures.js`, `src/game/Plane.jsx`, `src/game/Scene.jsx`,
> `src/game/gameRef.js`.
>
> The full visual brief lives in `aircraft-visual-upgrade-plan.md` (mirrored as
> `aircraft-visual-upgrade-r3f.md`). This document is the implementation record.

## Architecture

- **`aircraftGeometry.js`** — cached geometry factories and shared station
  samplers, with no React or material dependencies:
  - `createAirfoilWing(key, opts)` — continuous lofted NACA-style surface with
    taper, elliptical planform, rounded tips, twist, sweep, dihedral, gull
    bend, centre cutout, optional full-span (`centered`) mode, capped tips and
    a normal-orientation probe.
  - `wingStation(wing, t)` — chord, dihedral height, sweep, twist, thickness
    ratio and half-thickness at a spanwise station. Every bolt-on detail uses
    this so it sits on the real skin.
  - `continuousFuselage(key, spec)` — one Catmull-Rom-sampled `LatheGeometry`
    from tail tip to spinner seat.
  - `fuselageProfile`, `fuselageRadiusAt`, `hullTopAt` — world-Z hull
    samplers used to seat canopies, spines, armor, exhausts and roundels.
  - `createTailFin` — rounded swept fin/rudder profile.
  - `canopyGeometry` — teardrop glass shell.
  - `spineGeometry` — hull-following dorsal fairing (razorback, turtle deck,
    fillet).
  - Support factories: `twistedBlade`, `spinnerGeometry`, `pylonGeometry`,
    `navLensGeometry`, `cannonBarrel`, `bevelBox`, `lathe`.
- **`textures.js`** — procedural canvas generators: `aircraftLiveryTexture(id)`
  (per-airframe paint sheet), `normalFrom()`, `roughnessFrom()` and
  `bumpFrom()`. Data maps stay in `NoColorSpace`; colour maps in sRGB.
- **`AircraftBuilder.jsx`** — assembly only. `Fuselage`, `Canopy`,
  `DorsalSpine`, `Wing`, `Tail`, `LandingGear`, `Ordnance`, `Propulsion` and
  `BiplaneRig` compose named `THREE.Group`s. Materials are cached per
  airframe/presentation/tier in `airframeMaterials()` and attached with
  `material={...}` so R3F can batch.
- **`AircraftModel.jsx`** — one-line compatibility re-export.

## Assembly rules

1. Every attached part overlaps its parent by at least 2 cm or is joined by a
   visible strut/fairing. No floating parts.
2. Wings, stabilisers, elevators, ailerons, fins and rudders are continuous
   tapered airfoils. No rectangular wing-root boxes or stepped slabs.
3. Details are seated through `wingStation` / `hullTopAt`, not hand-tuned
   offsets.
4. Ordnance and national markings use dedicated materials; `mats.trim` (the
   player's UI accent) is never used for them.
5. Decals sit `0.005` above the surface with `polygonOffset`.

## Silhouettes

| ID | Airframe | Distinct features |
|----|----------|-------------------|
| 0 | Sparrow Mk I | Continuous full-span upper wing with centre cutout, continuous lower wings, 4 interplane + 4 cabane struts, rigging wires, open cockpit, radial cowl, 2-blade prop, V-strut gear with spoked wheels, tail skid, 1 MG per side |
| 1 | Falcon V2 | Continuous swept monoplane, conventional swept tail, razorback spine, flush teardrop canopy, obsidian/gunmetal gloss, invasion stripes, drop tanks + upgrade missiles, 2 MGs per wing |
| 2 | Hawker Hurricane | Thick blended wing roots, fabric-ribbed rear fuselage, tall curved fin, framed greenhouse canopy, high turtle-deck spine, 3-blade prop, ventral radiator, RAF brown/green camo, 4 MGs per wing |
| 3 | F4U Corsair | Continuous inverted gull wing, cowl flaps, wing-root oil-cooler intakes, aft teardrop canopy, tall rounded naval fin, deep navy `#10223a`, radial cowl, 3 guns per wing, HVAR rails |
| 4 | Tempest Mk.II | Continuous elliptical laminar wing, 4 wing-embedded 20 mm cannons, blunt Centaurus cowl, 4-blade prop, frameless bubble canopy, dorsal fillet, RAF dark-green/ocean-grey camo, symmetric RP-3 rails |

## Materials

- High tier: `MeshPhysicalMaterial` paint with clearcoat (`0.28`, or `0.55`
  for the gloss Falcon), procedural livery map, roughness map and a light
  normal map.
- Lower tier / pixel art: `MeshStandardMaterial` with the pixel camo sheet and
  no normal/bump, preserving the crisp retro look.
- Glass: `MeshPhysicalMaterial`, `roughness: 0.15`, `metalness: 0.1`,
  `opacity: 0.75`, clearcoat `1`, IOR `1.5`; transmission only on the highest
  tier; `depthWrite: false`.
- Exhausts: dark gunmetal (`metalness: 0.8`, `roughness: 0.35`) with sooty
  openings and a transparent soot streak. No glowing nose spheres.
- Insignia: dedicated blue/white/red materials with `polygonOffsetFactor: -4`.
- Ordnance: dedicated olive body + dark tip materials, independent of trim.
- Finishes: Sparrow bare silver + olive anti-glare; Falcon obsidian/gunmetal
  with invasion stripes; Hurricane RAF brown/green over sky grey; Corsair deep
  navy semi-gloss (`0.65 / 0.35`) with salt wear; Tempest grey-green camo with
  Centaurus cowl band, elliptical wings and dorsal fillet.

## Canopies and spines

- Framed canopies use `canopyGeometry` plus painted metal arches, a
  longitudinal crown rail and, for greenhouse types, sill rails.
- Interiors always include a dark tub/floor, seat cushion, backrest, headrest
  and instrument panel. The seat is raised above the hull skin so it is
  visible through the glass.
- Open cockpits use a leather coaming ring, a dark opening disc, a framed
  windscreen and a visible seat/headrest.
- Dorsal fairings are `spineGeometry` lofts whose bottom edge follows the real
  hull top and whose width tapers into the fin. No straight floating blades.

## Empennage and gear

- Every aircraft has a fin, hinged rudder, symmetrical stabiliser, two
  elevators, hinge hardware, fin flash and a tailwheel or tail skid.
- The fin base is seated at the lowest hull height under its root chord minus
  `0.07`; the rudder overlaps the fin trailing edge by 5 cm and the elevators
  overlap the stabiliser trailing edge by 2 cm.
- Gear is modelled down and complete: chrome oleo, painted lower leg, drag
  link, torque links, axle, hub, tire and spokes where appropriate, plus an
  open bay door hinged at the wing skin and hanging inboard of the leg.

## Weapon sockets (no gameplay drift)

`Wing` registers one invisible `object3D` per gun muzzle into
`gunMuzzleRefs`. `Plane.jsx` publishes the live array on
`gameRef.gunMuzzles`; `Scene.jsx` spawns tracers from
`socket.getWorldPosition()` instead of hardcoded offsets. Socket counts are
**2 / 4 / 8 / 6 / 4** for Sparrow / Falcon / Hurricane / Corsair / Tempest.
Volley damage is preserved exactly: with `N` sockets,
`perShotDamage = 2 * gunDamage / N`. Heat, fire rate, aim ray and rocket logic
are unchanged. If sockets are missing (GLB A/B path or first frame) Scene
falls back to the original two-offset spawn.

Upgrade gates are visual only: `gun>=1` adds gun pods, `armor>=1` armour
plates, `engine>=2` intake fairings, `rocket>=1` finned underwing ordnance.
Falcon drop tanks are part of the airframe; its missiles remain upgrade-gated.

## Refs preserved

`propRef` (spinning group), `elevRef` / `rudderRef` / `flapL` / `flapR`
(hinge groups), `vortexL` / `vortexR` (tip cones), `gunGlowMat` and
`gunGlowRef` are all still bound exactly where `Plane.jsx` expects them. The
propeller blur disc is a non-spinning sibling so it does not rotate with
`propRef`.

## Standard userData hooks

Every aircraft `THREE.Group` exposes `userData.propeller`,
`userData.propBlurDisc`, `userData.muzzleSockets` (named `muzzleSocket`
nodes) and `userData.upgradeMeshes` with `armorPlating`, `rocketPods`, `gun`
and `engineBoosters` arrays. Hangar previews discover sockets by name even
without the gameplay ref array.

## Artifact fixes (2026-11-28)

- `createAirfoilWing` replaced the old `ExtrudeGeometry`/`loftPanel` approach
  with a single lofted surface; old positional call sites were migrated to the
  options object so no wing silently fell back to a 1-unit default.
- Falcon twin booms and the two vertical wheel/ring artifacts were removed in
  favour of a conventional swept tail.
- Tempest pink trim no longer leaks into rocket tips or roundels; ordnance and
  insignia use dedicated materials.
- Guns moved to the wing leading edge with barrels extending forward; muzzle
  sockets now sit exactly at the barrel tips.
- Tail moved aft to the hull tail tip, with a gap-free fin root and overlapping
  rudder/elevators.
- Dorsal spines now follow the hull instead of floating above the tapering
  rear fuselage.
- Exhaust stacks, cowl flaps, wing-root intakes, ventral scoops and gear bay
  doors were re-seated on the sampled skin.
- Wing roundels use a corrected mid-chord half-thickness offset and the local
  gull/dihedral normal; fin flashes clear the beveled fin surface.

## Validation

- `npm test` 114/114; `npm run build` passes.
- Headless Chrome: all five airframes render with zero runtime errors; socket
  counts are 2/4/8/6/4 and volley damage stays `2 × (gunDamage × upgrade mul)`.
- Screenshots from side, front and 3/4 views show no floating parts, missing
  tail surfaces, detached wheels, white/pink blocks or z-fighting decals.
- Geometry memory is bounded: all caches are keyed (5 airframes × presentation
  × tier); swapping all five preview planes grows geometry count once, then
  plateaus. No per-swap disposal of shared GPU resources.
