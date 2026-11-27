# Unity — Current Best Practices (post-training-cutoff)

Practices that became the recommended default in Unity 6.1–6.6, after the model's
May 2025 training cutoff. Prefer these over older patterns.

Source: official Unity 6.6 manual and upgrade guides (see `VERSION.md`).

## Rendering

- **Use Render Graph for every custom render pass.** URP Compatibility Mode is removed
  as of 6.4; there is no supported legacy path.
- **Do not rely on dynamic batching.** It is obsolete in 6.6. Reach for the SRP Batcher,
  GPU instancing, static batching, or GPU Resident Drawer.
- **Use the Unity Compute Light Baker** (or the Progressive GPU Lightmapper) for new
  lighting work. The Progressive CPU Lightmapper is deprecated in 6.6.
- **Use input attachments to read depth in URP** on DX12/Vulkan instead of sampling a
  depth texture; this reduces bandwidth on tile-based mobile GPUs.
- **Tree-shade with 2D lights deliberately:** URP 6.6 supports rendering layers plus
  sorting layers, and allows stripping unused 2D light shader variants.
- **Prefer DX12's DXC compiler** and drop the DX11 fallback for faster shader builds,
  unless a target genuinely requires DX11.
- **Read/write meshes explicitly:** if a Particle System Shape module, Terrain detail
  mesh, or Mesh Collider needs CPU access, enable the mesh's **Read/Write** setting.
  6.6 no longer enables it automatically, and builds fail without it.

## Asset management

- **Adopt content directories for new content builds.** Unity 6.6 adds
  `BuildPipeline.BuildContentDirectory` and the `Loadable` API, with Addressables 4.0
  support. They supersede the AssetBundle pipeline for local content and de-duplicate
  assets automatically.
- **Declare import dependencies explicitly** in `ScriptedImporter` and
  `AssetPostprocessor` code. Unity 6.4 only reimports when a dependency's artifact
  actually changes; call `DependsOnSourceAsset` / `DependsOnArtifact` as needed.
- **Keep Addressables labels usage-based** (preload, on-demand, streaming) and migrate
  groups to the Content Directory schema where practical.
- **Use build history reports:** `Library/BuildHistory` and the Build Analysis window
  are available for every Player and content build.

## Scripting and diagnostics

- **Adopt the Managed Code Variant setting** instead of `DEVELOPMENT_BUILD`:
  - `Release` for shipping.
  - `Checked` for development checks and instrumentation.
  - `Debug` when a debugger and unoptimized code are required.
- **Replace `UNITY_64` with runtime `IntPtr.Size` checks.** Bitness is no longer known
  at script compile time.
- **Plan for `UNITY_64` / `DEVELOPMENT_BUILD` removal in 6.8.** Gate multi-version code
  with `UNITY_6000_6_OR_NEWER`.
- **Use `EntityId` end to end.** It is 8 bytes in 6.5+; never store it in an `int` and
  do not use `GetHashCode()` as a dictionary key.
- **Rely on serialized `Dictionary<TKey,TValue>`** with `[SerializeField]` in 6.6.
  Do not delete a legacy wrapper field before migrating its data across.
- **Prefer unmanaged ECS components.** Managed components and `IAspect` are deprecated;
  use `UnityObjectRef<T>` and `CompanionComponent<T>` instead.
- **Remember `OnDisable` now cascades on `Object.Destroy`** (6.4). Remove manual
  descendant propagation to avoid duplicate callbacks.

## UI

- **Author custom controls with `[UxmlElement]` / `[UxmlAttribute]`.** The UXML
  Factory/Traits path is removed in 6.6.
- **Use `style.translate/rotate/scale`** instead of `VisualElement.transform` (6.2).
- **Use UXML attributes and custom attribute converters** for complex data types, and
  `UxmlObjects` for non-visual elements inside visual elements.
- **Migrate event overrides** to `HandleEventTrickleDown` / `HandleEventBubbleUp` and
  use `StopPropagation` instead of `PreventDefault`.

## Editor and workflow

- **Use the new Hierarchy window** (default in 6.6) for large scenes, custom columns,
  horizontal scrolling, and mixed GameObject/entity views.
- **Use selection history** (toolbar or Ctrl/Cmd+Shift+[ / ]) to navigate recent selections.
- **Host Editor tools in custom windows** via `ISupportsEditorTools` and custom
  `EditorToolContext` / `EditorTool` implementations.
- **Use Define Constraints on native plug-ins** to conditionally include them in builds.
- **Use the project-local `Logs/Editor.log`** or `Application.consoleLogPath` in
  automation; pass `-useGlobalLog` only if a single global log is required.
- **Use Project Auditor from the Editor** (built in since 6.4) and its Roslyn analyzers
  for static-field/domain-reload issues (`AutoStaticsCleanup`, `NoAutoStaticsCleanup`).

## Audio, animation, XR

- **Ambisonic audio:** 2nd/3rd order files are supported (9/16 channels) but require a
  third-party or custom decoder plug-in.
- **Cinemachine 3 is the core version** in 6.6 — plan migrations from Cinemachine 2,
  which has a different API and data format.
- **Animation Rigging and Timeline are core packages** in 6.6.
- **Target OpenXR** for XR; the VR Module, Magic Leap, and HoloLens 2 support are
  removed or deprecated.

## Android

- **Ship Adaptive icons only** — Legacy and Round icons are removed in 6.6.
- **Require OpenGL ES 3.1** — ES 3.0 devices without Vulkan can no longer run the app.
  Transition shaders with the **Use OpenGL ES 3.0 shaders** setting.
- **Set Android App Category to Game** to retain fixed orientation/resizability on
  Android 16 large-screen devices.
- **Target API level 26+** and use Gradle 9.1 / AGP 9.0 expectations for custom templates.

## Change verification

- **Re-bake lighting after changing baker backends**; results are not bit-identical.
- **Expect YAML diffs after upgrading to 6.6**; reserialize assets deliberately.
- **Recompile precompiled assemblies** after enum-size and `EntityId` changes to avoid
  `MissingFieldException` and serialization failures.

---

Last verified: 2026-11-23
