# Unity — Breaking Changes by Version

Upgrade path covered: **2022 LTS → 6.0 LTS → 6.1 → 6.2 → 6.3 LTS → 6.4 → 6.5 → 6.6**.
Read the guides in release order; a downgrade or skip can hide required changes.

Source: official Unity 6.6 upgrade guides (see `VERSION.md` for links).

---

## Unity 6.0 LTS (from 2022 LTS)

- **Enlighten Baked GI removed.** Scenes are switched to a Progressive Lightmapper
  (GPU on Apple silicon, CPU elsewhere). Enlighten Realtime GI is supported only up to Unity 6.
- **Auto Generate lighting removed**; `Lightmapping.Bake` / `BakeAsync` must be used
  instead of waiting for auto-bake.
- **Ambient probe / skybox reflection probe are no longer baked by default.**
  Existing projects relying on the old automatic behavior get a default Lighting Data Asset.
- **`Object.FindObjectsOfType` / `FindObjectOfType` are obsolete.** Use
  `FindObjectsByType` / `FindAnyObjectByType` (unsorted; sort manually if order matters).
- **`GraphicsFormat.DepthAuto`, `ShadowAuto`, `VideoAuto` are obsolete** and produce
  compile errors. They map to `GraphicsFormat.None`; depth-only checks must change.
- **`LightingSettings.filteringGaussRadius*` (int) deprecated** in favor of
  `filteringGaussianRadius*` (float).
- **`RenderPipelineEditorUtility.FetchFirstCompatibleTypeUsingScriptableRenderPipelineExtension`**
  deprecated in favor of `GetDerivedTypesSupportedOnCurrentPipeline` (also returns all types).
- **`CustomEditorForRenderPipelineAttribute` / `VolumeComponentMenuForRenderPipelineAttribute`**
  deprecated; combine `CustomEditor` / `VolumeComponentMenu` with
  `SupportedOnRenderPipelineAttribute`.
- **UI Toolkit event handling reorganized:** `ExecuteDefaultAction` /
  `ExecuteDefaultActionAtTarget` deprecated; `HandleEventTrickleDown` /
  `HandleEventBubbleUp` replace them, and `PreventDefault` is deprecated.
- **Mipmap limits are opt-in for runtime 2D `Texture2D`** constructed with default constructors.
- **Physics torque changes** for `ForceMode.VelocityChange` / `Acceleration` in
  `AddForceAtPosition` and `AddExplosionForce`.
- **Android:** `UnityPlayer` Java class split into `UnityPlayerForActivityOrService` /
  `UnityPlayerForGameActivity`; it no longer extends `FrameLayout`.
- **7-Zip fork with zstandard removed** from the Editor.
- **`UPM_CACHE_PATH` and `UPM_NPM_CACHE_PATH` are no longer supported**; use `UPM_CACHE_ROOT`.

## Unity 6.1 (from 6.0 LTS)

- **Window menu regrouping breaks custom shortcuts** for Package Manager, Asset Store,
  Services, My Assets, and Version Control.
- **`_FORWARD_PLUS` shader keyword replaced by `_CLUSTER_LIGHT_LOOP`.** Update custom shaders.
- **PVRTC texture compression deprecated**; migrate to ASTC or ETC.
- **`Rigidbody.SetDensity` deprecated**; use `Rigidbody.mass`.
- **Android toolchain defaults changed:** Gradle 8.11, AGP 8.7.2, SDK cmdline tools 16.0, NDK r27c.
- **Windows default Auto Graphics API is now DirectX 12** for new/updated projects.

## Unity 6.2 (from 6.1)

- **A set of shader APIs is deprecated** (see 6.2 release notes for the full list).
- **URP `AfterRendering` timing changed** to always run after the final blit. Use
  `AfterRenderingPostProcessing` to keep rendering into an intermediate texture.
- **URP `SetupRenderPasses` deprecated**; rewrite Scriptable Renderer Features with
  the Render Graph system and `AddRenderPasses`.
- **UI Toolkit `VisualElement.transform` deprecated**; use
  `style.translate/rotate/scale` and `resolvedStyle.translate/rotate/scale`.

## Unity 6.3 LTS (from 6.2)

- **`AccessibilityRole` converted from flags enum to standard enum**; remove bitwise role combinations.
- **`AccessibilityRole` / `AccessibilityState` underlying type changed from `int` to `byte`.**
  Recompile precompiled assemblies.
- **`AccessibilityNode.selected` renamed to `AccessibilityNode.invoked`** (deprecated alias).
- **Search Index Manager window removed**; use Preferences > Search > Indexing.
- **`UnityEngine.Experimental.GlobalIllumination` ID fields changed from `int` to `EntityId`**
  (`instanceID` renamed `entityID`, forwarding property kept).
- **`Scene.handle` type changed from `int` to `SceneHandle`** (implicitly convertible).
- **URP Compatibility Mode removed**; Render Graph is mandatory. The
  `URP_COMPATIBILITY_MODE` define stops working in 6.4.
- **Legacy ETC compressor removed**; projects are migrated to the default ETC compressor.
- **Experimental lightmapping APIs removed** (`AdditionalBakedProbes`); `CustomBake`
  obsolete — use `LightTransport.IProbeIntegrator`.
- **Netcode for GameObjects 2.x:** `NetworkTransform.Update` can no longer be overridden;
  override `NetworkTransform.OnUpdate` (non-authority only).
- **Multiplay Hosting removed** from Editor/runtime and Multiplayer Services 2.0.
- **Adaptive Performance is a core module**, not a package. Delete custom package copies.
- **`UPM_NPM_CACHE_PATH` no longer supported**; use `UPM_CACHE_ROOT`.
- **`[SerializeField]` is restricted to fields**; misuse is a compile error
  (use `[field: SerializeField]` for auto-property backing fields).
- **USS parser is stricter**; invalid selectors/syntax now block import.
- **Magic Leap support deprecated/limited to existing projects.**

## Unity 6.4 (from 6.3)

- **Asset Database artifact dependencies are narrower.** `ScriptedImporter` /
  `AssetPostprocessor` code that relied on transitive reimports may stop running.
  Declare `AssetImportContext.DependsOnSourceAsset` or `DependsOnArtifact` explicitly.
- **`OnDisable` now fires on all descendants when `Object.Destroy` is used**
  (matching `DestroyImmediate`). Remove manual propagation workarounds — they double-call.
- **URP Compatibility Mode fully removed**; `URP_COMPATIBILITY_MODE` define removed.
- **SRP Core physics dependency is now soft.** Disabling the physics module breaks local volumes;
  packages using physics must declare `com.unity.modules.physics` explicitly.
- **`IVolume` interface removed**; custom volume types use `VolumeGizmoDrawer`.
- **`LightShadowCasterMode` renamed:** `NonLightmappedOnly` → `ShadowMask`,
  `Everything` → `DistanceShadowMask`.
- **Project Auditor is built into the Editor**; some analyzer APIs became internal.
- **Apple runtime libraries changed paths** (`Frameworks/UnityRuntime.framework/UnityRuntime`);
  simulator runtime is now static. Update post-processing scripts.
- **HoloLens 2 support deprecated**; migrate to OpenXR.

## Unity 6.5 (from 6.4)

- **2D low-level physics API renamed:** `LowLevelPhysics2D` → `PhysicsCore2D`,
  namespace `UnityEngine.LowLevelPhysics2D` → `Unity.U2D.Physics`.
  `PhysicsLowLevelSettings2D` asset → `Physics Core Settings 2D`.
  Gate with `UNITY_6000_5_OR_NEWER`.
- **Editor.log is project-local by default** (`<Project>/Logs/Editor.log`).
  Use `Application.consoleLogPath` or `-logFile`; `-useGlobalLog` restores old behavior.
- **Built-In Render Pipeline deprecated** (supported through the 6.7 LTS lifecycle).
- **Custom `RequestLightsDelegate` needs a π correction** for punctual light intensity.
- **Reflection Probe Node in Shader Graph deprecated**; use `SHADERGRAPH_REFLECTION_PROBE`.
- **Render Pipeline Core no longer depends on uGUI**; add `com.unity.ugui` explicitly if needed.
- **Legacy Render Graph API obsolete** for custom SRPs; use native render pass support.
- **`ModelImporter` obsolete APIs now error:** `isFileScaleUsed`→`useFileScale`,
  `normalImportMode`→`importNormals`, `optimizeMesh`→`optimizeMeshPolygons`/`optimizeMeshVertices`,
  `resampleRotations`→`resampleCurves`, `splitTangentsAcrossSeams`→`tangentImportMode`,
  `tangentImportMode`→`importTangents`.
- **Android:** `startInFullscreen` obsolete → `requestedVisibleWindowInsets`;
  minimum API level 26 (Android 8.0); x86-64 removed; `unity.launch-fullscreen` manifest entry removed.
- **`AndroidAssetPacks.RequestToUseMobileDataAsync` deprecated** → `ShowConfirmationDialogAsync`.
- **iOS `ReplayKit` obsolete**; use a native/third-party plug-in.
- **`InstanceID` replaced by `EntityId`** across APIs; `EntityId` is now 8 bytes.
  Never store it in an `int`, and do not use `GetHashCode()` as a dictionary key.
- **Entities `ForEach` / `Job.WithCode` / `IAspect` removed** →
  `IJobEntity`, `SystemAPI.Query`, `IJob`, Component/EntityQuery APIs.
- **Legacy `GameObject` / `Component` shorthand properties removed**
  (`rigidbody`, `camera`, `light`, `renderer`, `collider`, …) → `GetComponent<T>()`.
- **VR Module removed**; use XR packages. Magic Leap support fully removed.
- **Unity ships internal `System.Text.Json`, `System.Collections.Immutable`,
  `System.Reflection.Metadata`, `System.Runtime.CompilerServices.Unsafe`**; user copies are dropped.

## Unity 6.6 (from 6.5)

- **Cinemachine 3 is a core package.** Cinemachine 2 projects are auto-migrated;
  Cinemachine 3 has a different API and data format.
- **YAML serialization changed:** word wrapping disabled; **Reduce Version Control Noise**
  setting removed; `serializeInlineMappingsOnOneLine` setter is a no-op. Expect
  unrelated-looking YAML diffs; consider `AssetDatabase.ForceReserializeAssets`.
- **Dynamic batching removed/obsolete.** Use SRP Batcher, GPU instancing, or static batching.
- **Render Pipeline Core no longer depends on Terrain**; add `com.unity.modules.terrain`
  explicitly if used indirectly.
- **Rendering Debugger legacy state management removed:** `DebugState`, `DebugState<T>`,
  `DebugStateBool/Int/Float/Color/Vector`, legacy `DebugUIDrawer`, `DebugStateAttribute`,
  `LegacyStyles` no longer compile. Implement `ISerializedDebugDisplaySettings` and
  custom widgets' `Create` method.
- **Surface shader generation uses the caching preprocessor** (behavior changes).
- **Progressive CPU Lightmapper deprecated.** Migrate to Unity Compute Light Baker or
  Progressive GPU Lightmapper; baked lighting may look different.
- **Performance Testing API (`com.unity.test-framework.performance`) is a core package.**
- **Android: Legacy and Round icons removed** — only Adaptive icons are supported.
- **Android: `-androidChainedSignalHandlerBehavior legacy` removed** (logs an error,
  falls back to default).
- **Android minimum OpenGL ES raised from 3.0 to 3.1.**
  `PlayerSettings.openGLRequireES31` is deprecated (getter always true, setter no-op).
  New setting: **Use OpenGL ES 3.0 shaders** transitions shaders.
- **`UNITY_64` and `DEVELOPMENT_BUILD` are deprecated** (warnings now; hard removal in 6.8).
  Replace with `IntPtr.Size` checks, `UNITY_ENABLE_CHECKS`,
  `UNITY_INCLUDE_INSTRUMENTATION`, `Debug.isDebugBuild`, or the Managed Code Variant.
- **`BuildOptions.ForceEnableAssertions` obsolete** → `PlayerSettings.SetManagedCodeVariant(..., Checked)`.
- **`CoreBuildData.developmentBuild` obsolete** (always false) → `CoreBuildData.useDiagnosticChecks`.
- **`Dictionary<TKey,TValue>` fields now serialize** when marked `[SerializeField]`.
  Wrapper/derived dictionary solutions keep working; migrate data manually.
- **`DefaultEventSystem.LegacyInputProcessor` removed**;
  `UIToolkitInputConfiguration.SetRuntimeInputBackend` is a compile error — delete calls.
- **UXML Factory/Traits workflow removed**; use `UxmlElement` / `UxmlAttribute`.

---

Last verified: 2026-11-23
