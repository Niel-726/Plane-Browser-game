using UnityEngine;

namespace CityDestruction.Core
{
    /// <summary>Parks, paths, hedges and wind-sway trees for generated city lots.</summary>
    public static class CityNatureKit
    {
        static GameObject Part(Transform root, string name, Vector3 pos, Vector3 scale, Material mat, PrimitiveType type = PrimitiveType.Cube)
        {
            var go = GameObject.CreatePrimitive(type);
            go.name = name;
            go.transform.SetParent(root, false);
            go.transform.localPosition = pos;
            go.transform.localScale = scale;
            // Paths/hedges/grass must stay axis-aligned; only tree canopies are
            // rotated by the caller.
            go.GetComponent<MeshRenderer>().sharedMaterial = mat;
            var col = go.GetComponent<Collider>();
            if (col != null) { col.enabled = false; Object.Destroy(col); }
            return go;
        }

        public static void BuildPark(Transform root, Vector3 centre, float size, System.Random rng, GameObject prefab)
        {
            var grass = CityVisualPalette.Get(new Color(0.14f, 0.27f, 0.15f), 0.9f, 0f);
            var path = CityVisualPalette.Get(new Color(0.55f, 0.52f, 0.46f), 0.7f, 0f);
            var hedge = CityVisualPalette.Foliage(new Color(0.18f, 0.42f, 0.22f));

            Part(root, "ParkGrass", centre + new Vector3(0, 0.42f, 0), new Vector3(size, 0.3f, size), grass);

            // Winding gravel path (two crossing legs) through the park.
            float off = (float)(rng.NextDouble() - 0.5) * size * 0.25f;
            Part(root, "ParkPath", centre + new Vector3(off, 0.6f, 0), new Vector3(size * 0.86f, 0.08f, 1.6f), path);
            Part(root, "ParkPath", centre + new Vector3(0, 0.61f, off), new Vector3(1.6f, 0.08f, size * 0.86f), path);

            // Low perimeter hedge with a gap for the path.
            for (int i = 0; i < 4; i++)
            {
                float x = i < 2 ? -size * 0.45f : size * 0.45f;
                float z = (i % 2 == 0) ? -size * 0.45f : size * 0.45f;
                Part(root, "Hedge", centre + new Vector3(x, 0.85f, z), new Vector3(size * 0.24f, 0.7f, 0.9f), hedge);
            }

            // Varied trees: trunk + canopy with wind-sway foliage shader.
            int count = 2 + rng.Next(3);
            for (int i = 0; i < count; i++)
            {
                float x = (float)(rng.NextDouble() - 0.5) * size * 0.64f;
                float z = (float)(rng.NextDouble() - 0.5) * size * 0.64f;
                float s = 0.65f + (float)rng.NextDouble() * 0.7f;
                var p = centre + new Vector3(x, 0, z);
                Part(root, "Trunk", p + new Vector3(0, 1.4f * s, 0), new Vector3(0.34f * s, 2.8f * s, 0.34f * s),
                    CityVisualPalette.Metal(new Color(0.32f, 0.22f, 0.15f)), PrimitiveType.Cylinder);
                var canopy = Part(root, "Canopy", p + new Vector3(0, 3.4f * s, 0),
                    new Vector3(2.2f * s, 2.6f * s, 2.2f * s),
                    CityVisualPalette.Foliage(i % 2 == 0 ? new Color(0.18f, 0.46f, 0.24f) : new Color(0.24f, 0.52f, 0.26f)),
                    PrimitiveType.Sphere);
                canopy.transform.localRotation = Quaternion.Euler(0, (float)rng.NextDouble() * 360f, 0);
            }
        }
    }
}
