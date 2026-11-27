# Aircraft Visual Upgrade Plan — Unity Project

> **SUPERSEDED** — do not implement from this document. The playable runtime is
> React Three Fiber, not Unity; the active plan is `aircraft-visual-upgrade-r3f.md`.
> This file is kept only as a historical reference for a hypothetical Unity port.

> **Goal**: Transform aircraft visual fidelity from "functional" to "simulation-grade" while maintaining 60+ FPS on target hardware.

---

## 1. Art & Visual Enhancement

### 1.1 PBR Material Workflow

| Stage | Tool | Output | Unity Import |
|-------|------|--------|--------------|
| **Base Color / Albedo** | Substance Painter / Blender | 4K → 2K mipmapped | sRGB, no alpha |
| **Normal Map** | Substance Painter (bake from HP) | 2K OpenGL format | **Normal Map** type, BC5 compression |
| **ORM (AO/Roughness/Metallic)** | Substance Painter | 2K packed: R=AO, G=Roughness, B=Metallic | Linear, BC7 |
| **Emissive** | Substance Painter | 1K (cockpit, nav lights) | HDR, BC6H |
| **Detail/Noise** | Substance Designer | 512 tiling | Linear, override tiling 10× |

**Unity Material Setup (URP/HDRP Lit):**
```csharp
// URP Lit Shader Graph — key node setup
// 1. Sample Texture 2D (BaseColor) → Base Color
// 2. Sample Texture 2D (Normal) → Normal Space: Tangent → Normal
// 3. Sample Texture 2D (ORM) → Split: R→Occlusion, G→Smoothness(1-Rough), B→Metallic
// 4. Add Detail Normal (triplanar) blended at 0.3 strength for rivet/panel lines
// 5. Emission from Emissive map × Color (animated for nav lights)
```

### 1.2 Surface Detail Techniques

| Technique | Implementation | Cost |
|-----------|----------------|------|
| **Rivet/Panel Lines** | Detail normal map (triplanar, world-space UV) | ~0.5ms GPU |
| **Paint Chipping** | Curvature map → mask → lerp base/damaged albedo | Shader-only |
| **Exhaust Soot** | Vertex color (red channel) × soot texture | Free (vertex) |
| **Rain/Wetness** | Global wetness parameter → lower roughness, add clearcoat | 1 global float |
| **IR Signature** | Custom pass: emissive × engine throttle (HDRP) | Custom pass |

### 1.3 Post-Processing Stack (URP Volume)

```csharp
// Priority: 10 (aircraft-specific override)
VolumeProfile aircraftProfile = new VolumeProfile();
aircraftProfile.Add<Bloom>(b => {
    b.intensity.value = 0.15f;
    b.threshold.value = 1.2f;
    b.scatter.value = 0.7f;          // Anamorphic flare for engine glow
    b.tint.value = new Color(1f, 0.9f, 0.7f);
});
aircraftProfile.Add<ColorAdjustments>(c => {
    c.postExposure.value = 0.3f;      // Compensate for HDR sky
    c.contrast.value = 15f;
    c.colorFilter.value = new Color(1f, 0.98f, 0.95f); // Warmth
});
aircraftProfile.Add<LiftGammaGain>(l => {
    l.gamma.value = new Vector4(1.05f, 1.02f, 0.98f, 1f);
});
aircraftProfile.Add<Vignette>(v => {
    v.intensity.value = 0.15f;
    v.smoothness.value = 0.4f;
});
aircraftProfile.Add<ChromaticAberration>(c => c.intensity.value = 0.05f);
aircraftProfile.Add<LensDistortion>(l => l.scale.value = -0.05f); // Barrel for wide FOV
aircraftProfile.Add<DepthOfField>(d => {
    d.active = true;
    d.focusDistance.value = 50f;
    d.aperture.value = 2.8f;
    d.focalLength.value = 50f;
});
```

**Anti-Aliasing**: 
- **Desktop**: TAA (jitter 0.5, sharpen 0.3) + FSR2 Quality
- **Mobile/VR**: MSAA 4× + SMAA

---

## 2. Technical Unity Implementation

### 2.1 Asset Import Pipeline

```csharp
// Editor script: Assets/Editor/AircraftImportProcessor.cs
class AircraftImportProcessor : AssetPostprocessor
{
    void OnPreprocessModel()
    {
        ModelImporter importer = assetImporter as ModelImporter;
        if (!assetPath.Contains("/Aircraft/")) return;

        // Scale & units
        importer.globalScale = 1f;           // Source in meters
        importer.fileScale = 1f;
        importer.unitConversion = ModelImporterUnitConversion.ConvertToMeters;

        // Optimize
        importer.optimizeMeshPolygons = true;
        importer.optimizeMeshVertices = true;
        importer.importBlendShapes = false;  // Unless morph targets needed
        importer.importVisibility = false;
        importer.importCameras = false;
        importer.importLights = false;

        // Animation (if any)
        importer.animationType = ModelImporterAnimationType.None;

        // Read/Write for runtime mesh modification (damage)
        importer.isReadable = true;

        // LOD generation (see 2.2)
        importer.generateSecondaryUV = true; // For lightmaps/detail
    }

    void OnPreprocessTexture()
    {
        if (!assetPath.Contains("/Aircraft/")) return;
        TextureImporter ti = assetImporter as TextureImporter;
        
        // Defaults per suffix
        if (assetPath.EndsWith("_Normal.png")) {
            ti.textureType = TextureImporterType.NormalMap;
            ti.normalMapFilter = TextureImporterNormalMapFilter.Standard;
        }
        else if (assetPath.EndsWith("_ORM.png") || assetPath.EndsWith("_Roughness.png") 
              || assetPath.EndsWith("_Metallic.png") || assetPath.EndsWith("_AO.png")) {
            ti.sRGBTexture = false;
            ti.textureCompression = TextureImporterCompression.CompressedHQ;
        }
        else if (assetPath.EndsWith("_Emissive.png")) {
            ti.sRGBTexture = false;
            ti.textureCompression = TextureImporterCompression.CompressedHQ;
            ti.hdrFilter = TextureImporterHDRFilter.Auto;
        }
        else { // Albedo
            ti.sRGBTexture = true;
            ti.textureCompression = TextureImporterCompression.CompressedHQ;
        }
        
        // Mipmaps for all
        ti.mipmapEnabled = true;
        ti.mipmapFilter = TextureImporterMipFilter.KaiserFilter;
        ti.streamingMipmaps = true;
        ti.streamingMipmapsPriority = 50; // High priority for aircraft
    }
}
```

### 2.2 LOD Strategy

| LOD | Distance | Tri Budget | Texture Res | Features |
|-----|----------|------------|-------------|----------|
| **LOD0** | 0–50m | 45k–60k | 2K/4K | Full PBR, detail normals, animated controls |
| **LOD1** | 50–200m | 12k–18k | 1K | Simplified geo, baked AO in albedo, no detail normal |
| **LOD2** | 200–800m | 3k–5k | 512 | No normal map (ORL only), merged meshes |
| **LOD3** | 800m+ | 800–1.2k | 256 | Single mesh, unlit/vertex-lit, billboard option |

**Unity LODGroup Setup:**
```csharp
// Component: AircraftLODController.cs
[RequireComponent(typeof(LODGroup))]
public class AircraftLODController : MonoBehaviour
{
    [SerializeField] Renderer[] lod0Renderers;
    [SerializeField] Renderer[] lod1Renderers;
    [SerializeField] Renderer[] lod2Renderers;
    [SerializeField] Renderer[] lod3Renderers;

    void Awake()
    {
        var group = GetComponent<LODGroup>();
        group.SetLODs(new[]
        {
            new LOD(0.6f, lod0Renderers),   // 60% screen height
            new LOD(0.25f, lod1Renderers),  // 25%
            new LOD(0.1f, lod2Renderers),   // 10%
            new LOD(0.02f, lod3Renderers)   // 2% → billboard
        });
        group.recalculateBounds();
        
        // Cross-fade dithering (URP)
        foreach (var r in lod0Renderers.Concat(lod1Renderers))
            r.material.SetFloat("_LODFadeCrossfade", 1);
    }
}
```

### 2.3 Render Pipeline Choice

| Factor | **URP** | **HDRP** |
|--------|---------|----------|
| **Target** | Mobile, VR, mid-range PC | High-end PC, console |
| **Aircraft Fit** | ✅ Excellent for sim | ✅ Best for cinematic |
| **Custom Passes** | Render Features (easy) | Custom Pass Volume (powerful) |
| **Deferred** | ✅ (URP 14+) | ✅ Native |
| **Ray Tracing** | ❌ | ✅ (reflections, AO) |
| **Volumetric Clouds** | Manual | Built-in |
| **Migration Cost** | Low | Medium (shader rewrite) |

**Recommendation**: Start with **URP 14+ (Deferred)**. Add HDRP-only features via Render Features:
- Screen-space reflections (SSR) for canopy
- Volumetric fog/light shafts for god rays
- Custom "IR Vision" pass for thermal view

### 2.4 Instancing & Batching

```csharp
// GPU Instancing for fleet/formation flying
// Enable on all aircraft materials
material.enableInstancing = true;

// Per-instance data via MaterialPropertyBlock
MaterialPropertyBlock mpb = new MaterialPropertyBlock();
mpb.SetVector("_BaseColor", squadronColor);
mpb.SetFloat("_EngineThrottle", throttle);    // Drives exhaust glow
mpb.SetFloat("_DamageState", damage);         // Drives paint chipping
mpb.SetVector("_NavLightPhase", new Vector4(phaseR, phaseG, phaseB, 0));
renderer.SetPropertyBlock(mpb);
```

**SRP Batcher**: All aircraft shaders **must** use `CBUFFER_START(UnityPerMaterial)` layout. Avoid per-object `MaterialPropertyBlock` changes every frame — batch by squadron.

---

## 3. Skillset, Tools & Production Pipeline

### 3.1 Modeling (Blender → Unity)

| Step | Blender Action | Export Setting |
|------|----------------|----------------|
| **1. High-Poly** | Subdivision + Boolean for panel lines | — |
| **2. Low-Poly** | Retopo (Quad Remesher → manual cleanup) | Tri count per LOD table |
| **3. UV Layout** | UDIM for 4K (LOD0), single 2K atlas (LOD1+) | Margin 4px, no overlap |
| **4. Bake** | Cycles: Normal (OpenGL), AO (16 samples), Curvature | 16-bit EXR → convert |
| **5. Export** | FBX 7.4 binary, **Apply Transform**, **Y-Up** | `!` prefix in filename = no auto-import |

### 3.2 Texturing (Substance Painter)

```
Project Template: PBR Metallic Roughness (OpenGL)
Document Resolution: 4096 (LOD0), 2048 (LOD1)
Color Space: Linear for ORM/Normal, sRGB for BaseColor
Export Preset: Unity URP/HDRP (custom)
  → Output maps: BaseColor, Normal_OpenGL, ORM, Emissive, Curvature, Thickness
  → Naming: {meshName}_BaseColor.png, {meshName}_Normal.png, etc.
```

**Smart Materials to Build:**
- `Airframe_Metal` (aluminum, rivets, panel lines)
- `Composite_Carbon` (weave normal, anisotropic roughness)
- `Glass_Canopy` (clearcoat 1.0, IOR 1.52, Fresnel)
- `Tire_Rubber` (roughness 0.9, subtle normal)
- `Exhaust_Inconel` (heat discoloration gradient, emissive)

### 3.3 Shader Authoring

**Shader Graph (URP) — Master Graph Structure:**

```
┌─────────────────────────────────────────────────────────────┐
│                    Aircraft_Master (Sub Graph)              │
├─────────────────────────────────────────────────────────────┤
│  Inputs: BaseColor, Normal, ORM, Emissive, DetailNormal,    │
│          Curvature, Thickness, _EngineThrottle, _Damage,    │
│          _NavLightPhase, _Wetness, _IRMode                  │
├─────────────────────────────────────────────────────────────┤
│  1. BASE LAYER                                               │
│     Sample BaseColor → Albedo                                │
│     Sample ORM → Split → Occlusion, Smoothness, Metallic    │
│     Sample Normal (TS) + DetailNormal (World, triplanar)    │
│        → Blend (Overlay, 0.3) → Normal                       │
│     Emissive × _EngineThrottle (exhaust) + _NavLightPhase   │
├─────────────────────────────────────────────────────────────┤
│  2. WEATHERING (Curvature-driven)                           │
│     Chipping = step(curvature, _Damage)                      │
│     Albedo = lerp(BaseColor, ChippedColor, Chipping)        │
│     Smoothness = lerp(Smoothness, 0.1, Chipping)            │
├─────────────────────────────────────────────────────────────┤
│  3. ENVIRONMENTAL                                            │
│     Wetness: Smoothness = lerp(Smoothness, 0.95, _Wetness)  │
│            Clearcoat = _Wetness × 0.5                        │
│     IR Mode: Output = Emissive × Thickness (engine heat)    │
├─────────────────────────────────────────────────────────────┤
│  4. OUTPUT → Lit Master Node                                 │
└─────────────────────────────────────────────────────────────┘
```

**HLSL Snippet — Custom Lighting (for IR/Heat Signature):**
```hlsl
// Include in Custom Lighting.hlsl for Shader Graph Custom Function
half3 AircraftLighting(Varyings input, half3 normal, half3 viewDir, 
                       half3 albedo, half metallic, half smoothness, 
                       half occlusion, half3 emission, 
                       half engineThrottle, half irMode)
{
    // Standard PBR
    half3 brdf = BRDF(albedo, metallic, smoothness, normal, viewDir, occlusion);
    
    // IR/Heat overlay (additive, no lighting)
    half3 heat = emission * engineThrottle * saturate(1.0 - metallic);
    half3 ir = heat * _HeatColorGradient(engineThrottle); // 1D texture
    
    return lerp(brdf, ir, irMode) + emission; // Emission always visible
}
```

### 3.4 Performance Budget (Target: 60 FPS @ 1080p, RTX 3060 / PS4-class / Mid-range laptop)

| Category | Budget | Measurement |
|----------|--------|-------------|
| **Vertex Shader** | 1.0 ms | LOD0: 55k tri × 2 (shadow + main) |
| **Pixel Shader** | 3.5 ms | 1080p, 2.5 overdraw, 160 ALU (more headroom vs 1440p) |
| **Shadow Map** | 0.5 ms | 1024×1024, 3 cascades, PCF 3×3 |
| **Post-Process** | 1.0 ms | Bloom + DOF + Color Grading (TAA only, no FSR2 needed) |
| **Total GPU** | **~6.0 ms** | **Headroom: 10.7 ms** (16.67 ms frame budget) |
| **Draw Calls** | < 20 | 1 LOD0 + 3 LODs (batched) |
| **SetPass Calls** | 4 | Shared material + 3 property blocks |
| **VRAM (Textures)** | 120 MB | 2K×4 + 1K×8 + 512×16 (BC7) — drop 4K for 1080p |

**1080p-specific adjustments:**
- Texture resolution stepped down one tier (4K→2K, 2K→1K) — negligible visual difference at 1080p
- Shadow map 1024² + 3 cascades sufficient for aircraft engagement distances
- TAA (jitter 0.5, sharpen 0.25) — no upscaler needed at native 1080p
- Can afford **higher LOD0 tri budget (60k–75k)** and **keep detail normals at LOD1**

---

## 4. Implementation Roadmap

| Phase | Duration | Deliverables |
|-------|----------|--------------|
| **1. Foundation** | 2 weeks | Import pipeline, LODGroup prefab, base URP Lit shader |
| **2. PBR Materials** | 3 weeks | Substance library, 3 aircraft textured, ORM workflow |
| **3. Detail & Weathering** | 2 weeks | Detail normals, curvature chipping, wetness system |
| **4. Lighting & Post** | 1 week | Volume profiles, TAA/FSR2, HDR sky integration |
| **5. Advanced FX** | 2 weeks | Exhaust shader, nav light animation, IR mode, SSR |
| **6. Optimization** | 1 week | GPU instancing, SRP Batcher audit, memory profiling |
| **7. Polish** | 1 week | LOD cross-fade, distance culling, QoL tools |

---

## 5. Quick-Start Checklist

- [ ] Switch project to **URP 14+ (Deferred)**
- [ ] Create `AircraftImportProcessor.cs` (auto-setup)
- [ ] Build **Substance template** + smart materials
- [ ] Model **LOD0–LOD3** in Blender (naming: `aircraft_LOD0`, `aircraft_LOD1`…)
- [ ] Author **Shader Graph master** with sub-graphs
- [ ] Set up **Volume Profile** prefab for aircraft camera
- [ ] Enable **GPU Instancing** + **SRP Batcher** on all mats
- [ ] Profile with **Frame Debugger** + **GPU Profiler**

---

## 6. References & Resources

| Resource | Link |
|----------|------|
| URP 14 Deferred Rendering | `https://docs.unity3d.com/Packages/com.unity.render-pipelines.universal@14.0/manual/deferred-rendering.html` |
| Shader Graph PBR Master Node | `https://docs.unity3d.com/Packages/com.unity.shadergraph@14.0/manual/PBR-Master-Node.html` |
| Substance → Unity Export | `https://docs.substance3d.com/spdoc/unity-export-172368109.html` |
| GPU Instancing Best Practices | `https://docs.unity3d.com/Manual/GPUInstancing.html` |
| Frame Debugger Workflow | `https://docs.unity3d.com/Manual/FrameDebugger.html` |

---

*Generated for Unity 6 (6000.x) + URP 14+ / HDRP 14+*
*Adjust triangle budgets for your target platform (mobile: ÷3, VR: ÷2)*