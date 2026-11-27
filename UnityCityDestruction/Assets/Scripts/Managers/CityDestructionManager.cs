using System;
using System.Collections.Generic;
using UnityEngine;
using CityDestruction.Buildings;
using CityDestruction.Core;

namespace CityDestruction.Managers
{
    [Serializable]
    public class SecondaryObjective
    {
        public string id;
        public string label;
        public int target;
        public int current;
        public bool IsComplete => current >= target;
    }

    /// <summary>
    /// Subscribes to every Building, tracks total HP -> destruction %,
    /// DAMAGE $ money, and secondary objectives. Pushes results to HUD via SO channels.
    /// </summary>
    public class CityDestructionManager : MonoBehaviour
    {
        [Header("Win Target")]
        [Range(0f, 1f)] public float targetDestruction = 0.65f;

        [Header("Secondary Objectives")]
        [SerializeField] List<SecondaryObjective> objectives = new List<SecondaryObjective>
        {
            new SecondaryObjective { id = "landmarks", label = "Landmarks Destroyed", target = 3 },
            new SecondaryObjective { id = "snatch",    label = "Snatch Targets",      target = 1 },
        };

        [Header("UI Channels (assign ScriptableObject assets)")]
        public FloatEventSO destructionPercentEvent;
        public FloatEventSO damageMoneyEvent;
        public StringEventSO objectiveEvent;

        public float DestructionPercent { get; private set; }
        public float TotalDamageMoney { get; private set; }
        public IReadOnlyList<SecondaryObjective> Objectives => objectives;

        readonly List<Building> buildings = new List<Building>();
        float totalMaxHealth;
        float remainingHealth;
        int landmarksTotal, landmarksDestroyed;
        int snatchTotal, snatchDone;

        public void RegisterBuilding(Building b)
        {
            if (b == null || buildings.Contains(b)) return;
            buildings.Add(b);
            b.OnDamaged += HandleDamaged;
            b.OnDestroyed += HandleDestroyed;
            totalMaxHealth += b.MaxHealth;
            remainingHealth += b.MaxHealth;
            if (b.IsLandmark) landmarksTotal++;
            if (b.IsSnatchTarget) snatchTotal++;
            RefreshObjectives();
            UpdatePercent();
        }

        public void ClearAll()
        {
            foreach (var b in buildings)
            {
                b.OnDamaged -= HandleDamaged;
                b.OnDestroyed -= HandleDestroyed;
            }
            buildings.Clear();
            totalMaxHealth = remainingHealth = 0f;
            TotalDamageMoney = 0f;
            landmarksTotal = landmarksDestroyed = snatchTotal = snatchDone = 0;
        }

        void HandleDamaged(Building b, float dmg)
        {
            remainingHealth = Mathf.Max(0f, remainingHealth - dmg);
            TotalDamageMoney += dmg * b.MoneyPerDamage;
            damageMoneyEvent?.Raise(TotalDamageMoney);
            UpdatePercent();
        }

        void HandleDestroyed(Building b)
        {
            TotalDamageMoney += b.MoneyValue;
            damageMoneyEvent?.Raise(TotalDamageMoney);
            if (b.IsLandmark) landmarksDestroyed++;
            if (b.IsSnatchTarget) snatchDone++;
            RefreshObjectives();
            UpdatePercent();
        }

        void UpdatePercent()
        {
            DestructionPercent = totalMaxHealth > 0f ? 1f - (remainingHealth / totalMaxHealth) : 0f;
            destructionPercentEvent?.Raise(DestructionPercent);
        }

        void RefreshObjectives()
        {
            SetObjective("landmarks", $"Landmarks Destroyed: {landmarksDestroyed}/{landmarksTotal}");
            SetObjective("snatch", $"Snatch Targets: {snatchDone}/{snatchTotal}");
            // Keep serialised list in sync for Inspector / save systems
            foreach (var o in objectives)
            {
                if (o.id == "landmarks") o.current = landmarksDestroyed;
                if (o.id == "snatch") o.current = snatchDone;
            }
        }

        void SetObjective(string id, string text) => objectiveEvent?.Raise($"{id}|{text}");

        public bool MeetsTarget() => DestructionPercent >= targetDestruction;
    }
}
