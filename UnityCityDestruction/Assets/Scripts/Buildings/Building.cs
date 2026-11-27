using System;
using System.Collections.Generic;
using UnityEngine;
using CityDestruction.Core;

namespace CityDestruction.Buildings
{
    /// <summary>
    /// Attach to every city structure. Tracks HP, swaps meshes on damage/destruction,
    /// emits events so CityDestructionManager + HUD update without polling.
    /// When no art prefabs are assigned, damage and rubble are generated at
    /// runtime so the standalone prototype still reads visually.
    /// </summary>
    [RequireComponent(typeof(Collider), typeof(Rigidbody))]
    public class Building : MonoBehaviour, IDamageable
    {
        [SerializeField] BuildingConfigSO config;
        [SerializeField] string buildingId;
        [SerializeField] string displayName = "Building";

        public event Action<Building, float> OnDamaged;
        public event Action<Building> OnDestroyed;

        public bool IsDestroyed { get; private set; }
        public float Health01 => Mathf.Clamp01(currentHealth / config.maxHealth);
        public bool IsLandmark => config != null && config.isLandmark;
        public bool IsSnatchTarget => config != null && config.isSnatchTarget;
        public string Id => buildingId;
        public string DisplayName => displayName;
        public float MaxHealth => config != null ? config.maxHealth : 100f;
        public float MoneyPerDamage => config != null ? config.moneyPerDamage : 0f;
        public int MoneyValue => config != null ? config.moneyValue : 0;

        float currentHealth;
        bool swappedToDamaged;
        Renderer[] facadeRenderers;
        Color facadeTint = Color.white;
        int facadeFloors = 8;

        void Awake()
        {
            var rb = GetComponent<Rigidbody>();
            if (rb != null) { rb.isKinematic = true; rb.useGravity = false; }
            if (config != null) currentHealth = config.maxHealth;
            CacheFacadeRenderers();
        }

        /// <summary>Called by IslandCityGenerator after AddComponent (config not set in Inspector).</summary>
        public void Init(BuildingConfigSO cfg) => Init(cfg, Color.white, 8);

        public void Init(BuildingConfigSO cfg, Color tint, int floors)
        {
            config = cfg;
            facadeTint = tint;
            facadeFloors = Mathf.Max(1, floors);
            if (config == null) return;
            currentHealth = config.maxHealth;
            enabled = true;
            CacheFacadeRenderers();
            ApplyDamageState();
        }

        public void TakeDamage(float amount, Vector3 hitPoint, string sourceId = null)
        {
            if (IsDestroyed || amount <= 0f || config == null) return;
            currentHealth = Mathf.Max(0f, currentHealth - amount);
            OnDamaged?.Invoke(this, amount);
            CityDecals.Spawn(hitPoint, new Color(0.1f, 0.08f, 0.07f, 0.8f), 3f);

            if (!swappedToDamaged && Health01 <= 0.5f && config.damagedPrefab != null)
            {
                swappedToDamaged = true;
                SwapMesh(config.damagedPrefab);
            }
            // Applies to swapped visuals too: scorch + embers go through a
            // MaterialPropertyBlock so shared materials stay untouched.
            ApplyDamageState();
            if (currentHealth <= 0f) DestroyBuilding(hitPoint);
        }

        // Collision-based damage (dragon body / debris impact)
        void OnCollisionEnter(Collision col)
        {
            if (IsDestroyed) return;
            // Unity 5+ exposes collision force as `impulse` (the old
            // `impactForceSum` was removed and breaks compilation in Unity 6).
            float impact = col.impulse.magnitude;
            if (impact > 80f)
            {
                Vector3 point = col.contacts.Length > 0 ? col.contacts[0].point : transform.position;
                TakeDamage(impact * 0.15f, point);
            }
        }

        void DestroyBuilding(Vector3 hitPoint)
        {
            IsDestroyed = true;
            if (config.debrisFX != null)
                Instantiate(config.debrisFX, hitPoint, Quaternion.identity);
            if (config.rubblePrefab != null) SwapMesh(config.rubblePrefab);
            else BuildProceduralRubble();
            OnDestroyed?.Invoke(this);
        }

        void SwapMesh(GameObject prefab)
        {
            var old = transform.Find("Visual");
            if (old != null) Destroy(old.gameObject);
            var go = Instantiate(prefab, transform);
            go.name = "Visual";
            go.transform.localPosition = Vector3.zero;
            go.transform.localRotation = Quaternion.identity;
            go.transform.localScale = Vector3.one;
            CacheFacadeRenderers();
            // New damaged renderers must re-enter the visibility grid.
            CityVisibility.Register(gameObject);
        }

        void CacheFacadeRenderers()
        {
            var visual = transform.Find("Visual");
            if (visual == null) return;
            var renderers = visual.GetComponentsInChildren<Renderer>(true);
            var found = new List<Renderer>();
            foreach (var r in renderers)
            {
                // sharedMaterial never clones; only facade-mesh renderers need
                // the damage property block.
                if (r.sharedMaterial == CityVisualPalette.Facade()) found.Add(r);
            }
            facadeRenderers = found.ToArray();
        }

        void ApplyDamageState()
        {
            if (facadeRenderers == null) return;
            float damage = 1f - Health01;
            foreach (var r in facadeRenderers)
                CityVisualPalette.ApplyFacade(r, facadeTint, facadeFloors, damage);
        }

        void BuildProceduralRubble()
        {
            var visual = transform.Find("Visual");
            if (visual != null) visual.gameObject.SetActive(false);

            var rubble = new GameObject("Visual_Rubble");
            rubble.transform.SetParent(transform, false);
            // Prefab buildings carry a (w, h, w) parent scale. Cancel it here so
            // rubble chunks stay world-sized instead of becoming tall stretched
            // blocks when the building collapses.
            var ps = transform.localScale;
            rubble.transform.localScale = new Vector3(
                Mathf.Abs(ps.x) > 0.0001f ? 1f / ps.x : 1f,
                Mathf.Abs(ps.y) > 0.0001f ? 1f / ps.y : 1f,
                Mathf.Abs(ps.z) > 0.0001f ? 1f / ps.z : 1f);
            var mat = CityVisualPalette.Get(new Color(0.34f, 0.32f, 0.3f), 0.12f, 0f);
            for (int i = 0; i < 5; i++)
            {
                float a = i * 1.257f;
                float r = 0.8f + i * 0.16f;
                var chunk = SpawnChunk(rubble.transform, mat);
                chunk.transform.localPosition = new Vector3(Mathf.Cos(a) * r, 0.18f + i * 0.06f, Mathf.Sin(a) * r);
                chunk.transform.localScale = new Vector3(1.25f - i * 0.12f, 0.34f + i * 0.05f, 1.1f - i * 0.1f);
                chunk.transform.localRotation = Quaternion.Euler(0, a * Mathf.Rad2Deg, 0);
            }
        }

        GameObject SpawnChunk(Transform parent, Material mat)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.name = "RubbleChunk";
            go.transform.SetParent(parent, false);
            go.GetComponent<MeshRenderer>().sharedMaterial = mat;
            var col = go.GetComponent<Collider>();
            if (col != null) { col.enabled = false; Destroy(col); }
            return go;
        }
    }
}
