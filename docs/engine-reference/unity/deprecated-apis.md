# Unity — Deprecated and Removed APIs

Replacement tables for Unity 6000.6.10f1. Do not suggest the "Don't use" column in new
code, and migrate it on sight when reviewing existing code.

Source: official Unity 6.0–6.6 upgrade guides (see `VERSION.md`).

## Engine / Object APIs

| Don't use | Use instead | Since |
|-----------|-------------|-------|
| `Object.FindObjectsOfType` | `Object.FindObjectsByType` (unsorted) | 6.0 |
| `Object.FindObjectOfType` | `Object.FindAnyObjectByType` | 6.0 |
| `InstanceID` and `GetInstanceID()`-based APIs | `EntityId` / `GetEntityId()` | 6.5 |
| `GameObject.rigidbody`, `.camera`, `.light`, `.renderer`, `.collider`, `.audio`, `.animation`, `.particleSystem`, … | `GameObject.GetComponent<T>()` | 6.5 |
| `Component.rigidbody`, `.camera`, `.light`, `.renderer`, `.collider`, `.audio`, … | `Component.GetComponent<T>()` | 6.5 |
| `GameObject.AddComponent(string)` | `GameObject.AddComponent<T>()` | 6.5 |
| `GameObject.SampleAnimation(clip, time)` | `AnimationClip.SampleAnimation(go, time)` | 6.5 |
| `GameObject.PlayAnimation(obj)` / `StopAnimation()` | `animation.Play()` / `animation.Stop()` | 6.5 |
| `Rigidbody.SetDensity` | `Rigidbody.mass` | 6.1 |
| `LightShadowCasterMode.NonLightmappedOnly` | `LightShadowCasterMode.ShadowMask` | 6.4 |
| `LightShadowCasterMode.Everything` | `LightShadowCasterMode.DistanceShadowMask` | 6.4 |

## Lighting

| Don't use | Use instead | Since |
|-----------|-------------|-------|
| Enlighten Baked GI backend | Progressive Lightmapper / Unity Compute Light Baker | 6.0 |
| Auto Generate lighting | `Lightmapping.Bake` / `BakeAsync` | 6.0 |
| `LightingSettings.filteringGaussRadiusAO/Direct/Indirect` | `LightingSettings.filteringGaussianRadiusAO/Direct/Indirect` | 6.0 |
| Progressive CPU Lightmapper | Unity Compute Light Baker or Progressive GPU Lightmapper | 6.6 |
| `AdditionalBakedProbes` experimental API | `LightTransport.IProbeIntegrator` | 6.3 |
| Experimental `CustomBake` | `LightTransport.IProbeIntegrator` | 6.3 |

## Graphics / Rendering

| Don't use | Use instead | Since |
|-----------|-------------|-------|
| `GraphicsFormat.DepthAuto` | `GraphicsFormat.None` + `depthStencilFormat` | 6.0 |
| `GraphicsFormat.ShadowAuto` | `GraphicsFormat.None` + `shadowSamplingMode` | 6.0 |
| `GraphicsFormat.VideoAuto` | No direct equivalent — pick an explicit format | 6.0 |
| URP Compatibility Mode | Render Graph API | 6.3 (removed 6.4) |
| `ScriptableRendererFeature.SetupRenderPasses` | `AddRenderPasses` with Render Graph | 6.2 |
| URP `AfterRendering` (for intermediate textures) | `AfterRenderingPostProcessing` | 6.2 |
| `RenderPipelineEditorUtility.FetchFirstCompatibleTypeUsingScriptableRenderPipelineExtension` | `GetDerivedTypesSupportedOnCurrentPipeline` | 6.0 |
| `CustomEditorForRenderPipelineAttribute` | `CustomEditor` + `SupportedOnRenderPipelineAttribute` | 6.0 |
| `VolumeComponentMenuForRenderPipelineAttribute` | `VolumeComponentMenu` + `SupportedOnRenderPipelineAttribute` | 6.0 |
| `DebugState`, `DebugState<T>`, `DebugStateBool/Int/Float/Color/Vector` | `ISerializedDebugDisplaySettings` | 6.6 |
| Legacy `DebugUIDrawer` | `DebugUI.Widget.Create()` returning a `VisualElement` | 6.6 |
| `DebugStateAttribute`, `LegacyStyles` | Removed — migrate to `ISerializedDebugDisplaySettings` | 6.6 |
| `IVolume` | `VolumeGizmoDrawer` | 6.4 |
| `_FORWARD_PLUS` shader keyword | `_CLUSTER_LIGHT_LOOP` | 6.1 |
| Dynamic batching | SRP Batcher, GPU instancing, static batching | 6.6 |
| Shader Graph Reflection Probe Node | Custom Function with `SHADERGRAPH_REFLECTION_PROBE(ViewDir, Normal, LOD)` | 6.5 |

## Asset pipeline / Editor

| Don't use | Use instead | Since |
|-----------|-------------|-------|
| `ModelImporter.isFileScaleUsed` | `ModelImporter.useFileScale` | 6.5 |
| `ModelImporter.normalImportMode` | `ModelImporter.importNormals` | 6.5 |
| `ModelImporter.optimizeMesh` | `optimizeMeshPolygons` and/or `optimizeMeshVertices` | 6.5 |
| `ModelImporter.resampleRotations` | `ModelImporter.resampleCurves` | 6.5 |
| `ModelImporter.splitTangentsAcrossSeams` | `ModelImporter.tangentImportMode` | 6.5 |
| `ModelImporter.tangentImportMode` | `ModelImporter.importTangents` | 6.5 |
| Implicit transitive reimports in `ScriptedImporter` / `AssetPostprocessor` | `AssetImportContext.DependsOnSourceAsset` / `DependsOnArtifact` | 6.4 |
| `BuildOptions.ForceEnableAssertions` | `PlayerSettings.SetManagedCodeVariant(target, ManagedCodeVariant.Checked)` | 6.6 |
| `CoreBuildData.developmentBuild` | `CoreBuildData.useDiagnosticChecks` | 6.6 |
| Legacy ETC compressor | Default ETC compressor (ETCPACK Fast/Normal/Best for parity) | 6.3 |
| Search Index Manager window | Preferences > Search > Indexing | 6.3 |
| `UPM_CACHE_PATH` / `UPM_NPM_CACHE_PATH` | `UPM_CACHE_ROOT` (no exact replacement) | 6.0 / 6.3 |
| `Project Auditor` package | Built into the Editor | 6.4 |
| Custom code using `CodeModuleInstructionAnalyzer`, `InstructionAnalysisContext` | Embed a renamed copy of the old package | 6.4 |
| `PlayerSettings.Android.androidIsGame` | Android **App Category** Player setting | 6.3 |
| `PlayerSettings.Android.startInFullscreen` | `PlayerSettings.Android.requestedVisibleWindowInsets` | 6.5 |
| `AndroidAssetPacks.RequestToUseMobileDataAsync` | `AndroidAssetPacks.ShowConfirmationDialogAsync` | 6.5 |
| Android Legacy/Round icons | Adaptive icons only | 6.6 |
| `PlayerSettings.openGLRequireES31` | ES 3.1 is implied; use ES 3.0 shader transition setting | 6.6 |
| iOS `ReplayKit` | Native or third-party iOS plug-in | 6.5 |
| Multiplay Hosting | Migrate off the service (shut down Mar 31, 2026) | 6.3 |

## UI Toolkit

| Don't use | Use instead | Since |
|-----------|-------------|-------|
| `ExecuteDefaultAction` | `HandleEventBubbleUp` | 6.0 |
| `ExecuteDefaultActionAtTarget` | `HandleEventTrickleDown` | 6.0 |
| `PreventDefault()` | `StopPropagation()` | 6.0 |
| `VisualElement.transform` | `style.translate/rotate/scale`; `resolvedStyle.*` to read | 6.2 |
| UXML Factory/Traits (`UxmlFactory`, `UxmlTraits`) | `[UxmlElement]` / `[UxmlAttribute]` | 6.6 (removed) |
| `DefaultEventSystem.LegacyInputProcessor` | Removed — no replacement | 6.6 |
| `UIToolkitInputConfiguration.SetRuntimeInputBackend` | Removed — delete the call | 6.6 |

## Accessibility

| Don't use | Use instead | Since |
|-----------|-------------|-------|
| `AccessibilityNode.selected` | `AccessibilityNode.invoked` | 6.3 |
| Bitwise combinations of `AccessibilityRole` | One `AccessibilityRole` per node | 6.3 |
| `int`-sized `AccessibilityRole` / `AccessibilityState` | `byte`-backed enums (recompile precompiled code) | 6.3 |

## Entities / DOTS

| Don't use | Use instead | Since |
|-----------|-------------|-------|
| `Entities.ForEach` | `IJobEntity` or `SystemAPI.Query` | 6.5 |
| `Job.WithCode` | `IJob` | 6.5 |
| `IAspect` | Component and `EntityQuery` APIs | 6.5 |
| Class-based `IComponentData` | Unmanaged `struct` `IComponentData` + `UnityObjectRef<T>` | 6.6 (deprecated) |
| `ISharedComponentData` with reference-type fields | Unmanaged shared component data | 6.6 (deprecated) |
| `EntityManager.AddComponentObject` / `GetComponentObject` / `SetComponentObject` | `CompanionComponent<T>` + `GetCompanion<T>()` | 6.6 (deprecated) |
| `SystemAPI.ManagedAPI` | Unmanaged component APIs | 6.6 (deprecated) |

## Networking

| Don't use | Use instead | Since |
|-----------|-------------|-------|
| Netcode for GameObjects 1.x | Netcode for GameObjects 2.x | 6.3 |
| Overriding `NetworkTransform.Update` | Override `NetworkTransform.OnUpdate` (non-authority) | 6.3 |
| Authority logic in `NetworkTransform.Update` | `NetworkBehaviour` + `INetworkUpdateSystem` | 6.3 |

## Scripting symbols / diagnostics

| Don't use | Use instead | Since |
|-----------|-------------|-------|
| `#if UNITY_64` | Runtime `IntPtr.Size == 8` check | 6.6 (deprecated, removal 6.8) |
| `#if DEVELOPMENT_BUILD` (safety checks) | `#if UNITY_ENABLE_CHECKS` | 6.6 (deprecated, removal 6.8) |
| `#if DEVELOPMENT_BUILD` (profiling/logging) | `#if UNITY_INCLUDE_INSTRUMENTATION` | 6.6 (deprecated, removal 6.8) |
| `[Conditional("DEVELOPMENT_BUILD")]` | `[Conditional("UNITY_INCLUDE_INSTRUMENTATION")]` | 6.6 |
| Development Player runtime check | `Debug.isDebugBuild` | 6.6 |
| `UNITY_ASSERTIONS` / `ENABLE_PROFILER` reliance | Still defined transitionally — prefer new symbols | 6.6 |

---

Last verified: 2026-11-23
