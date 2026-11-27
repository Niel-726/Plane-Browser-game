using UnityEngine;

namespace CityDestruction.Buildings
{
    /// <summary>Per-building tuning. Create one per zone/type, assign in Inspector.</summary>
    [CreateAssetMenu(menuName = "CityDestruction/Building Config")]
    public class BuildingConfigSO : ScriptableObject
    {
        [Header("Health & Money")]
        public float maxHealth = 100f;
        public int moneyValue = 500;        // bonus $ on destroy
        public float moneyPerDamage = 2f;   // $ per HP dealt -> DAMAGE $

        [Header("Mesh Swap / Fracturing")]
        public GameObject damagedPrefab;    // swapped at <=50% HP
        public GameObject rubblePrefab;     // swapped at 0%
        public ParticleSystem debrisFX;

        [Header("Objectives")]
        public bool isLandmark;
        public bool isSnatchTarget;
    }
}
