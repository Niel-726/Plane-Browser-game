using UnityEngine;

namespace CityDestruction.Generation
{
    public enum GridCellType
    {
        DeepWater, Water, SandBeach, Road, Sidewalk,
        Building_Small, Building_Mid, Building_Skyscraper,
        Landmark, Park, Plaza, Empty
    }

    public enum CityZone { Residential = 0, Commercial = 1, Financial = 2 }

    [System.Serializable]
    public struct GridCell
    {
        public GridCellType type;
        public CityZone zone;
        public Vector3 worldPos;
        public float height;   // building height target (m)
        public Color color;
    }
}
