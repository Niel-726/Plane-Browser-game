using UnityEngine;

namespace CityDestruction.Core
{
    /// <summary>Road tiles, sidewalks and street furniture for the generated city.</summary>
    public static class CityStreetKit
    {
        static GameObject Part(Transform root, string name, Vector3 pos, Vector3 scale, Material mat, PrimitiveType type = PrimitiveType.Cube)
        {
            var go = GameObject.CreatePrimitive(type);
            go.name = name;
            go.transform.SetParent(root, false);
            go.transform.localPosition = pos;
            go.transform.localScale = scale;
            go.GetComponent<MeshRenderer>().sharedMaterial = mat;
            var col = go.GetComponent<Collider>();
            if (col != null) { col.enabled = false; Object.Destroy(col); }
            return go;
        }

        public static void BuildRoad(Transform root, Vector3 pos, float cell, int mask)
        {
            var road = Part(root, "Road", pos, new Vector3(cell, 0.2f, cell), CityVisualPalette.Road());
            CityVisualPalette.ApplyRoad(road.GetComponent<Renderer>(), mask);
        }

        // Sidewalk strips on every edge that touches a road cell.
        public static void BuildSidewalks(Transform root, Vector3 pos, float cell, int mask)
        {
            const float w = 2.2f;
            float e = cell * 0.5f - w * 0.5f;
            var mat = CityVisualPalette.Sidewalk();
            var curb = CityVisualPalette.Curb();
            if ((mask & 1) != 0) Part(root, "Sidewalk", pos + new Vector3(0, 0.12f, -e), new Vector3(cell, 0.24f, w), mat);
            if ((mask & 4) != 0) Part(root, "Sidewalk", pos + new Vector3(0, 0.12f, e), new Vector3(cell, 0.24f, w), mat);
            if ((mask & 2) != 0) Part(root, "Sidewalk", pos + new Vector3(e, 0.12f, 0), new Vector3(w, 0.24f, cell), mat);
            if ((mask & 8) != 0) Part(root, "Sidewalk", pos + new Vector3(-e, 0.12f, 0), new Vector3(w, 0.24f, cell), mat);
            // Thin kerb strips only on road-facing edges — a full-cell slab
            // covered every lot and read as a bright checkerboard.
            if ((mask & 1) != 0) Part(root, "Curb", pos + new Vector3(0, 0.27f, -e - w * 0.5f), new Vector3(cell, 0.14f, 0.35f), curb);
            if ((mask & 4) != 0) Part(root, "Curb", pos + new Vector3(0, 0.27f, e + w * 0.5f), new Vector3(cell, 0.14f, 0.35f), curb);
            if ((mask & 2) != 0) Part(root, "Curb", pos + new Vector3(e + w * 0.5f, 0.27f, 0), new Vector3(0.35f, 0.14f, cell), curb);
            if ((mask & 8) != 0) Part(root, "Curb", pos + new Vector3(-e - w * 0.5f, 0.27f, 0), new Vector3(0.35f, 0.14f, cell), curb);
        }

        public static void AddFurniture(Transform root, Vector3 pos, float cell, int mask, System.Random rng)
        {
            int connections = ((mask & 1) != 0 ? 1 : 0) + ((mask & 2) != 0 ? 1 : 0)
                            + ((mask & 4) != 0 ? 1 : 0) + ((mask & 8) != 0 ? 1 : 0);
            if (connections == 0) return;

            var metal = CityVisualPalette.Metal(new Color(0.42f, 0.46f, 0.5f));
            float e = cell * 0.5f - 1.6f;

            // Streetlight on one kerb.
            if (rng.NextDouble() < 0.45)
            {
                Part(root, "StreetlightPole", pos + new Vector3(e, 2.4f, e), new Vector3(0.14f, 2.4f, 0.14f), metal, PrimitiveType.Cylinder);
                Part(root, "StreetlightBulb", pos + new Vector3(e, 4.9f, e), new Vector3(0.42f, 0.42f, 0.42f),
                    CityVisualPalette.Beacon(new Color(1f, 0.82f, 0.45f)), PrimitiveType.Sphere);
            }

            // Traffic light at a 3/4-way junction.
            if (connections >= 3 && rng.NextDouble() < 0.6)
            {
                Part(root, "TrafficPole", pos + new Vector3(-e, 2.1f, -e), new Vector3(0.12f, 2.1f, 0.12f), metal, PrimitiveType.Cylinder);
                Part(root, "TrafficLight", pos + new Vector3(-e, 4.2f, -e), new Vector3(0.4f, 1.0f, 0.4f),
                    CityVisualPalette.Beacon(new Color(0.9f, 0.25f, 0.12f)));
            }

            // Hydrant / bench / parked car along the kerb.
            double roll = rng.NextDouble();
            if (roll < 0.25)
                Part(root, "Hydrant", pos + new Vector3(-e, 0.55f, e), new Vector3(0.35f, 1.1f, 0.35f),
                    CityVisualPalette.Awning(new Color(0.75f, 0.22f, 0.16f)), PrimitiveType.Cylinder);
            else if (roll < 0.5)
                Part(root, "Bench", pos + new Vector3(e * 0.4f, 0.45f, -e), new Vector3(1.8f, 0.5f, 0.6f),
                    CityVisualPalette.Awning(new Color(0.38f, 0.26f, 0.17f)));
            else if (roll < 0.75)
            {
                Part(root, "ParkedCarBody", pos + new Vector3(-e * 0.5f, 0.65f, -e * 0.6f), new Vector3(1.9f, 0.8f, 4f),
                    CityVisualPalette.Awning(new Color(0.55f + (float)rng.NextDouble() * 0.35f, 0.55f, 0.6f)));
                Part(root, "ParkedCarCabin", pos + new Vector3(-e * 0.5f, 1.15f, -e * 0.6f), new Vector3(1.6f, 0.5f, 2f),
                    CityVisualPalette.DarkGlass());
            }
        }
    }
}
