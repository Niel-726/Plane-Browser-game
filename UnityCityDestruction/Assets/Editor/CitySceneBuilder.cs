#if UNITY_EDITOR
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using CityDestruction.Buildings;
using CityDestruction.Core;
using CityDestruction.Generation;
using CityDestruction.Managers;

/// <summary>
/// Authors the two sample scenes described in docs/architecture/unity-city-rendering-plan.md.
/// Requires the scripts to be imported into a Unity 6.6 URP project.
/// </summary>
public static class CitySceneBuilder
{
    static void EnableSSAO(RenderPipelineAsset asset)
    {
        try
        {
            var so = new SerializedObject(asset);
            var renderers = so.FindProperty("m_RendererDataList");
            if (renderers == null || renderers.arraySize == 0) return;
            var data = renderers.GetArrayElementAtIndex(0).objectReferenceValue;
            if (data == null) return;
            var featureType = System.Type.GetType(
                "UnityEngine.Rendering.Universal.ScreenSpaceAmbientOcclusion, Unity.RenderPipelines.Universal.Runtime");
            if (featureType == null) return;
            var dataSo = new SerializedObject(data);
            var features = dataSo.FindProperty("m_RendererFeatures");
            if (features == null) return;
            for (int i = 0; i < features.arraySize; i++)
            {
                var existing = features.GetArrayElementAtIndex(i).objectReferenceValue;
                if (existing != null && existing.GetType() == featureType) return;
            }
            var feature = ScriptableObject.CreateInstance(featureType);
            feature.name = "ScreenSpaceAmbientOcclusion";
            AssetDatabase.AddObjectToAsset(feature, data);
            features.InsertArrayElementAtIndex(features.arraySize);
            features.GetArrayElementAtIndex(features.arraySize - 1).objectReferenceValue = feature;
            dataSo.ApplyModifiedProperties();
        }
        catch (System.Exception e)
        {
            Debug.LogWarning("City/Setup URP: SSAO renderer feature skipped: " + e.Message);
        }
    }

    /// <summary>One-click switch to URP. Uses only UnityEngine.Rendering APIs so
    /// this editor script compiles even before the URP package is installed.</summary>
    /// <summary>Removes missing-script components (e.g. a VolumeProfile asset
    /// accidentally attached to PostProcessVolume) from all open scenes.</summary>
    [MenuItem("City/Clean Missing Scripts")]
    public static void CleanMissingScripts()
    {
        int removed = 0;
        var roots = UnityEngine.SceneManagement.SceneManager.GetActiveScene().GetRootGameObjects();
        foreach (var root in roots)
        {
            foreach (var t in root.GetComponentsInChildren<Transform>(true))
            {
                var go = t.gameObject;
                if (go.name == "PostProcessVolume" || go.name == "Global Volume")
                {
                    removed += GameObjectUtility.RemoveMonoBehavioursWithMissingScript(go);
                }
            }
        }
        Debug.Log($"City/Clean Missing Scripts: removed {removed} component(s).");
    }

    [MenuItem("City/Fully Setup And Verify")]
    public static void FullSetupMenu() => FullSetup();

    /// <summary>Headless/batch entry point: switch to URP and build the inner city scene.</summary>
    public static void FullSetup()
    {
        SetupURP();
        BuildInner();
        AssetDatabase.SaveAssets();
        Debug.Log("[CityFullSetup] URP assigned and InnerCityLab scene built.");
    }

    [MenuItem("City/Setup URP")]
    public static void SetupURP()
    {
        RenderPipelineAsset asset = null;
        foreach (var guid in AssetDatabase.FindAssets("t:RenderPipelineAsset"))
        {
            var candidate = AssetDatabase.LoadAssetAtPath<RenderPipelineAsset>(AssetDatabase.GUIDToAssetPath(guid));
            if (candidate != null && candidate.GetType().Name.Contains("Universal")) { asset = candidate; break; }
        }

        if (asset == null)
        {
            bool created = EditorApplication.ExecuteMenuItem("Assets/Create/Rendering/URP Asset (with Universal Renderer)");
            if (!created)
            {
                Debug.LogError("City/Setup URP: install Universal RP from Package Manager first, then run this again.");
                return;
            }
            asset = Selection.activeObject as RenderPipelineAsset;
        }

        if (asset == null)
        {
            Debug.LogError("City/Setup URP: could not find or create a URP asset.");
            return;
        }

        GraphicsSettings.defaultRenderPipeline = asset;
        QualitySettings.renderPipeline = asset;
        EnableSSAO(asset);
        AssetDatabase.SaveAssets();
        Debug.Log($"City/Setup URP: active pipeline is '{asset.name}'. Rebuild the sample scenes so cameras get URP data.");
    }

    [MenuItem("City/Build Outer City Lab")]
    public static void BuildOuter() => Build("OuterCityLab", 96, 12f, 4242, true, 96);

    [MenuItem("City/Build Inner City Lab")]
    public static void BuildInner() => Build("InnerCityLab", 64, 12f, 12345, false, 64);

    static void Build(string name, int gridSize, float cellSize, int seed, bool skyline, int towers)
    {
        if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
        EnsureResourcesMaterial();
        EnsureDecalResources();
        var configs = EnsureBuildingConfigs();
        if (!Directory.Exists("Assets/Scenes")) Directory.CreateDirectory("Assets/Scenes");

        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

        var managerGo = new GameObject("CityDestructionManager");
        managerGo.AddComponent<CityDestructionManager>();

        var generatorGo = new GameObject("CityGenerator");
        var generator = generatorGo.AddComponent<IslandCityGenerator>();
        generator.gridSize = gridSize;
        generator.cellSize = cellSize;
        generator.seed = seed;
        generator.buildDistantSkyline = skyline;
        generator.skylineTowers = towers;
        generator.cityManager = managerGo.GetComponent<CityDestructionManager>();
        generator.smallConfig = configs[0];
        generator.midConfig = configs[1];
        generator.skyscraperConfig = configs[2];
        generator.landmarkConfig = configs[3];
        generatorGo.AddComponent<CityProfiler>();
        generatorGo.AddComponent<CityVisibility>();
        generatorGo.AddComponent<CityDecals>();

        AddLighting(skyline);
        AddPostProcessing();
        AddCamera(skyline);
        string path = $"Assets/Scenes/{name}.unity";
        EditorSceneManager.SaveScene(scene, path);
        // Unity 6 has no auto-bake; bake only after the scene has been saved
        // (baking an untitled scene throws in batch mode).
        Lightmapping.BakeAsync();
        var scenes = new List<EditorBuildSettingsScene>(EditorBuildSettings.scenes);
        if (!scenes.Exists((s) => s.path == path)) scenes.Add(new EditorBuildSettingsScene(path, true));
        EditorBuildSettings.scenes = scenes.ToArray();
        AssetDatabase.Refresh();
        Debug.Log($"CitySceneBuilder: created {path}");
    }

    static void EnsureResourcesMaterial()
    {
        if (!Directory.Exists("Assets/Resources")) Directory.CreateDirectory("Assets/Resources");
        const string path = "Assets/Resources/CityFacadeMaster.mat";
        var existing = AssetDatabase.LoadAssetAtPath<Material>(path);
        if (existing != null)
        {
            var existingAtlas = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/Resources/CityFacadeAtlas.asset");
            if (existing.HasProperty("_BaseMap") && existing.GetTexture("_BaseMap") == null && existingAtlas != null)
                existing.SetTexture("_BaseMap", existingAtlas);
            return;
        }
        var shader = Shader.Find("City/FacadeInstanced") ?? Shader.Find("Universal Render Pipeline/Lit");
        if (shader == null) { Debug.LogError("CitySceneBuilder: no URP shader available for facade material."); return; }
        var mat = new Material(shader) { name = "CityFacadeMaster", enableInstancing = true };
        const string atlasPath = "Assets/Resources/CityFacadeAtlas.asset";
        // Always regenerate: the atlas layout changed from 1 style to 4 quadrants.
        if (AssetDatabase.LoadAssetAtPath<Texture2D>(atlasPath) != null)
            AssetDatabase.DeleteAsset(atlasPath);
        var atlas = CityVisualPalette.FacadeTexture();
        AssetDatabase.CreateAsset(atlas, atlasPath);
        if (mat.HasProperty("_BaseMap")) mat.SetTexture("_BaseMap", atlas);
        AssetDatabase.CreateAsset(mat, path);
    }

    static void EnsureDecalResources()
    {
        const string quadPath = "Assets/Resources/DecalQuad.asset";
        if (AssetDatabase.LoadAssetAtPath<Mesh>(quadPath) == null)
        {
            var temp = GameObject.CreatePrimitive(PrimitiveType.Quad);
            var copy = Object.Instantiate(temp.GetComponent<MeshFilter>().sharedMesh);
            Object.DestroyImmediate(temp);
            AssetDatabase.CreateAsset(copy, quadPath);
        }
        const string matPath = "Assets/Resources/CityDecalInstanced.mat";
        var decalMat = AssetDatabase.LoadAssetAtPath<Material>(matPath);
        if (decalMat != null && !decalMat.enableInstancing)
        {
            decalMat.enableInstancing = true;
            EditorUtility.SetDirty(decalMat);
        }
        if (decalMat == null)
        {
            var shader = Shader.Find("City/DecalInstanced");
            if (shader != null) AssetDatabase.CreateAsset(new Material(shader) { name = "CityDecalInstanced", enableInstancing = true }, matPath);
            else Debug.LogError("CitySceneBuilder: City/DecalInstanced shader not found; decals will be disabled.");
        }
    }

    static BuildingConfigSO[] EnsureBuildingConfigs()
    {
        if (!Directory.Exists("Assets/Config")) Directory.CreateDirectory("Assets/Config");
        string[] names = { "Small", "Mid", "Skyscraper", "Landmark" };
        float[] hp = { 100f, 160f, 240f, 400f };
        int[] money = { 200, 350, 600, 1200 };
        var result = new BuildingConfigSO[4];
        for (int i = 0; i < 4; i++)
        {
            string path = $"Assets/Config/Building_{names[i]}.asset";
            var cfg = AssetDatabase.LoadAssetAtPath<BuildingConfigSO>(path);
            if (cfg == null)
            {
                cfg = ScriptableObject.CreateInstance<BuildingConfigSO>();
                cfg.maxHealth = hp[i];
                cfg.moneyValue = money[i];
                cfg.moneyPerDamage = 2f;
                cfg.isLandmark = i == 3;
                cfg.isSnatchTarget = i == 3;
                AssetDatabase.CreateAsset(cfg, path);
            }
            result[i] = cfg;
        }
        return result;
    }

    static void AddLighting(bool outer)
    {
        var sunGo = new GameObject("Sun");
        var sun = sunGo.AddComponent<Light>();
        sun.type = LightType.Directional;
        // Golden-hour key with cool sky fill, low angle for long street shadows.
        sun.intensity = 1.05f;
        sun.color = new Color(1f, 0.86f, 0.7f);
        sun.shadows = LightShadows.Soft;
        sun.shadowStrength = 0.78f;
        sunGo.transform.rotation = Quaternion.Euler(28f, -55f, 0f);

        var probeGo = new GameObject("Sky Reflection Probe");
        var probe = probeGo.AddComponent<ReflectionProbe>();
        probe.mode = ReflectionProbeMode.Baked;
        probe.size = outer ? new Vector3(768f, 200f, 768f) : new Vector3(300f, 120f, 300f);
        probe.resolution = 128;
        probe.boxProjection = true;
        probe.blendDistance = 12f;

        var lpGo = new GameObject("Light Probes");
        var group = lpGo.AddComponent<LightProbeGroup>();
        var positions = new List<Vector3>();
        float span = outer ? 300f : 120f;
        for (float x = -span; x <= span; x += 12f)
            for (float z = -span; z <= span; z += 12f)
                positions.Add(new Vector3(x, 2f, z));
        group.probePositions = positions.ToArray();
    }

    static void AddPostProcessing()
    {
        if (!Directory.Exists("Assets/Settings")) Directory.CreateDirectory("Assets/Settings");
        const string profilePath = "Assets/Settings/CityVolumeProfile.asset";
        var profile = AssetDatabase.LoadAssetAtPath<VolumeProfile>(profilePath);
        if (profile == null)
        {
            profile = ScriptableObject.CreateInstance<VolumeProfile>();
            AssetDatabase.CreateAsset(profile, profilePath);

            var tone = profile.Add<Tonemapping>(true);
            tone.mode.Override(TonemappingMode.ACES);
            var bloom = profile.Add<Bloom>(true);
            bloom.intensity.Override(0.3f);
            bloom.threshold.Override(1.15f);
            var color = profile.Add<ColorAdjustments>(true);
            color.postExposure.Override(-0.35f);
            color.contrast.Override(14f);
            color.saturation.Override(-6f);
            // URP 17 exposes SSAO as a renderer feature, not a VolumeComponent;
            // it is enabled on the renderer data by SetupURP().
            var vignette = profile.Add<Vignette>(true);
            vignette.intensity.Override(0.22f);
            EditorUtility.SetDirty(profile);
        }

        var volumeGo = new GameObject("Global Volume");
        var volume = volumeGo.AddComponent<Volume>();
        volume.isGlobal = true;
        volume.priority = 1f;
        volume.sharedProfile = profile;
    }

    static void AddCamera(bool outer)
    {
        var cameraGo = new GameObject("Main Camera");
        cameraGo.tag = "MainCamera";
        var camera = cameraGo.AddComponent<Camera>();
        // URP cameras need UniversalAdditionalCameraData or they render nothing.
        // Added by reflection so this script also compiles in non-URP projects.
        var urpCameraType = System.Type.GetType(
            "UnityEngine.Rendering.Universal.UniversalAdditionalCameraData, Unity.RenderPipelines.Universal.Runtime");
        if (urpCameraType != null) cameraGo.AddComponent(urpCameraType);
        camera.clearFlags = CameraClearFlags.Skybox;
        camera.fieldOfView = 58f;
        cameraGo.transform.position = outer ? new Vector3(0f, 220f, -620f) : new Vector3(0f, 80f, -220f);
        cameraGo.transform.LookAt(Vector3.zero);
        cameraGo.AddComponent<AudioListener>();
    }
}
#endif
