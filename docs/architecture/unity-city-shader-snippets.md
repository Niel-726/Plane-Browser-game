# Unity City — Shader and System Snippets

> Companion to `unity-city-rendering-plan.md`. Unity 6000.6.10f1 / URP 6.6 / PC 1080p60.
> Snippets are illustrative starting points, not drop-in finished shaders.

---

## 1. Facade master shader (URP HLSL, instanced tint + damage)

Use one master material. All per-building variation arrives through instance properties,
so SRP Batcher / GPU instancing remains effective.

```hlsl
// CityFacade.hlsl — URP Lit-compatible custom function / shader body excerpt
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

TEXTURE2D_ARRAY(_FacadeAtlas);
SAMPLER(sampler_FacadeAtlas);
float4 _FacadeAtlas_TexelSize;

CBUFFER_START(UnityPerMaterial)
    float4 _Tint;            // per-instance via MaterialPropertyBlock
    float  _Floors;          // storeys for this building
    float  _FacadeIndex;     // atlas slice
    float  _DamageAmount;    // 0..1 scorch + ember
    float  _EmissionStrength;
CBUFFER_END

struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; };
struct Varyings  { float4 positionCS : SV_POSITION; float3 positionWS : TEXCOORD0; float3 normalWS : TEXCOORD1; };

Varyings vert(Attributes v) {
    Varyings o;
    VertexPositionInputs p = GetVertexPositionInputs(v.positionOS.xyz);
    o.positionCS = p.positionCS;
    o.positionWS = p.positionWS;
    o.normalWS = TransformObjectToWorldNormal(v.normalOS);
    return o;
}

// World-space projected UVs: one module per 7.2m bay / 3.6m storey.
float2 FacadeUV(float3 posWS, float3 nWS) {
    float bay = 7.2, floorH = 3.6;
    if (abs(nWS.y) > 0.72) return float2(0.02, 0.02); // roof plate
    float2 uv = abs(nWS.x) > abs(nWS.z) ? float2(posWS.z, posWS.y) : float2(posWS.x, posWS.y);
    return float2(uv.x / bay, uv.y / floorH);
}

half4 frag(Varyings i) : SV_Target {
    float3 n = normalize(i.normalWS);
    float2 uv = FacadeUV(i.positionWS, n) * float2(1, _Floors);
    uv.y = frac(uv.y); // storey repeats without material clones

    half4 albedo = SAMPLE_TEXTURE2D_ARRAY(_FacadeAtlas, sampler_FacadeAtlas, uv, (uint)_FacadeIndex);
    // Hash-based lit windows: stable per storey/bay, no random texture.
    float cell = floor(FacadeUV(i.positionWS, n) * float2(1, _Floors));
    float lit = step(0.55, frac(sin(dot(cell, float2(12.9898, 78.233))) * 43758.5453));

    half3 base = albedo.rgb * _Tint.rgb;
    half3 scorch = lerp(base, half3(0.12, 0.09, 0.08), saturate(_DamageAmount * 0.78));
    half3 ember = half3(1.0, 0.28, 0.06) * saturate((_DamageAmount - 0.35) * 1.4);
    half3 col = scorch + ember * lit * _EmissionStrength;

    Light mainLight = GetMainLight();
    half ndl = saturate(dot(n, mainLight.direction));
    return half4(col * (0.25 + ndl * mainLight.color), 1);
}
```

**Notes**
- `_Tint`, `_Floors`, `_FacadeIndex`, `_DamageAmount` are set per renderer with a
  `MaterialPropertyBlock` — never by cloning materials.
- `Texture2DArray` replaces the current 128×128 single procedural texture; 8–16 slices
  at 2K, BC7/ASTC, mips, aniso 8.
- Keep shader variants ≤2 (damage on/off); branchless `saturate`/`step` maths.

---

## 2. Damage without material mutation (C#)

```csharp
// Building.cs — replacement for ApplyDamageTint()
static readonly int BaseColorId = Shader.PropertyToID("_Tint");
static readonly int DamageId = Shader.PropertyToID("_DamageAmount");
static readonly int EmissionId = Shader.PropertyToID("_EmissionStrength");
readonly MaterialPropertyBlock _mpb = new MaterialPropertyBlock();

void ApplyDamageState(float health01, Color tint, Renderer r) {
    float damage = 1f - Mathf.Clamp01(health01);
    _mpb.SetColor(BaseColorId, tint);
    _mpb.SetFloat(DamageId, damage);
    _mpb.SetFloat(EmissionId, damage > 0.35f ? 1f : 0f);
    r.SetPropertyBlock(_mpb); // per-renderer override; shared material untouched
}
```

Use `renderer.sharedMaterial` for inspection, `SetPropertyBlock` for overrides. Never
call `renderer.material` in hot paths — it clones and breaks batching.

---

## 3. Instanced skyline (C#)

```csharp
// One draw per mesh/material family, no GameObjects per tower.
var matrices = new Matrix4x4[towers.Count];
var colors = new Vector4[towers.Count];
for (int i = 0; i < towers.Count; i++) {
    var t = towers[i];
    matrices[i] = Matrix4x4.TRS(t.pos, t.rot, t.scale);
    colors[i] = t.tint;
}
var block = new MaterialPropertyBlock();
block.SetVectorArray("_Tint", colors);
Graphics.DrawMeshInstanced(mesh, 0, skylineMaterial, matrices, matrices.Length, block,
    ShadowCastingMode.Off, false, 0, null, LightProbeUsage.Off);
```

Keep skyline materials with `Enable GPU Instancing` on and no LODGroup/collider.
Beyond ~450 m swap to `PF_Impostor_Skyline` (8-angle atlas).

---

## 4. LODGroup setup (C#)

```csharp
var lod = go.AddComponent<LODGroup>();
lod.fadeMode = LODFadeMode.None; // no cross-fade; silhouette must stay solid
lod.SetLODs(new[] {
    new LOD(60f / 768f,  new[] { rL0 }),  // full kit + roof gear
    new LOD(140f / 768f, new[] { rL1 }),  // merged body, roof outline kept
    new LOD(260f / 768f, new[] { rL2 }),  // single box / silhouette
    new LOD(1f,          new[] { impostor }),
});
lod.RecalculateBounds();
```

Heights and roof crown must be identical across all levels — only surface detail changes.

---

## 5. Wet asphalt (Shader Graph, URP)

Graph nodes:
1. `Position (World)` → `Split` → `XZ` → `TilingAndOffset` → `Sample Texture2DArray` (noise + normal from ORM atlas).
2. `Smoothness` = lerp(0.15, 0.85, noise) — puddles are smooth, dry asphalt matte.
3. Reflection: **Custom Function** node (Reflection Probe node deprecated in 6.5):
   ```hlsl
   void CityReflection_float(float3 ViewDir, float3 Normal, float LOD, out float3 Out) {
       Out = SHADERGRAPH_REFLECTION_PROBE(ViewDir, Normal, LOD);
   }
   ```
   Feed `ViewDir = normalize(PositionWS - CameraPositionWS)`, `Normal`, `LOD = 1`.
4. Depth fade at puddle edges: `Scene Depth` (requires `Depth Texture` on) → `Linear01Depth`
   → `Smoothstep` to blend puddle alpha. Keep the graph opaque; no SSR in URP.
5. Keep variants ≤2; no per-material unique graphs.

---

## 6. Decals and VFX

- **Decals**: pooled quads on a dedicated renderer layer, atlas alpha for scorch/cracks/impact
  rings, ≤64 visible. Use a simple unlit Shader Graph with `_DecalAtlas` and per-instance
  `_DecalIndex` via `MaterialPropertyBlock`.
- **Fire/smoke**: one VFX Graph asset with GPU simulation, exposed `Damage01` input,
  `SendEvent` on building destruction. Flame cards additive (2-frame flipbook), smoke cards
  alpha (3–4 frames), camera-facing but snapped to the pixel grid. Cap 16 emitters / 120
  particles, shadows off, distance-culled. Emission scales with `Health01`, not one emitter
  per building.

---

## 7. URP asset bootstrapping (C#)

```csharp
#if UNITY_6000_6_OR_NEWER
var urp = GraphicsSettings.currentRenderPipeline as UniversalRenderPipelineAsset;
if (urp != null) {
    urp.renderScale = 1f;
    urp.supportsHDR = true;
    // Choose the R11G11B10 HDR buffer in the Inspector; the enum spelling has
    // changed across 6.x patches, so verify against the pinned 6.6.10f1 API.
    urp.msaaSampleCount = 4;
    urp.supportsCameraDepthTexture = true;
    urp.supportsCameraOpaqueTexture = false;
    urp.useSRPBatcher = true;
    urp.shadowDistance = 150f;
    urp.shadowCascadeCount = 4;
}
#endif
```

Custom render passes must use Render Graph (`RecordRenderGraph`); URP Compatibility Mode
is removed as of 6.4. Do not rely on dynamic batching (removed in 6.6).
