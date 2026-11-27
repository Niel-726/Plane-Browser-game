using UnityEngine;

namespace CityDestruction.Core
{
    /// <summary>
    /// Procedural architectural kit. Every part is a child of the building's
    /// Visual root, so Building/CityDestructionManager own collapse and debris
    /// without any extra registration.
    /// </summary>
    public static class CityArchitecture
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

        static void FacadePart(Transform root, string name, Vector3 pos, Vector3 scale, Color tint, int floors, int style)
        {
            SetFacade(Part(root, name, pos, scale, CityVisualPalette.Facade()), tint, floors, style);
        }

        static void SetFacade(GameObject go, Color tint, int floors, int style)
        {
            CityVisualPalette.ApplyFacade(go != null ? go.GetComponent<Renderer>() : null, tint, floors, 0f, style);
        }

        public static void Build(Transform root, float w, float h, Color tint, int floors, int variant, int style)
        {
            var stone = CityVisualPalette.Lot();
            var metal = CityVisualPalette.Metal(new Color(0.4f, 0.44f, 0.48f));
            float lobbyH = Mathf.Min(6f, h * 0.18f);

            // Ground-floor commercial lobby: dark storefront glazing + awning.
            Part(root, "Storefront", new Vector3(0, lobbyH * 0.5f, w * 0.5f),
                new Vector3(w * 0.86f, lobbyH * 0.8f, 0.25f), CityVisualPalette.DarkGlass());
            Part(root, "Awning", new Vector3(0, lobbyH * 0.92f, w * 0.52f),
                new Vector3(w * 0.95f, 0.3f, 1.2f), CityVisualPalette.Awning(new Color(0.32f, 0.37f, 0.42f)));
            Part(root, "Entrance", new Vector3(0, lobbyH * 0.38f, w * 0.53f),
                new Vector3(w * 0.22f, lobbyH * 0.62f, 0.2f), metal);

            float bodyH = h - lobbyH;
            if (variant == 0)
            {
                // L-shaped footprint: two offset wings.
                FacadePart(root, "BodyA", new Vector3(-w * 0.16f, lobbyH + bodyH * 0.5f, 0),
                    new Vector3(w * 0.68f, bodyH, w), tint, floors, style);
                FacadePart(root, "BodyB", new Vector3(w * 0.3f, lobbyH + bodyH * 0.34f, -w * 0.16f),
                    new Vector3(w * 0.4f, bodyH * 0.68f, w * 0.68f), tint, floors, (style + 2) % 4);
            }
            else if (variant == 1)
            {
                // Courtyard: four wings around a void.
                float o = w * 0.3f;
                FacadePart(root, "WingN", new Vector3(0, lobbyH + bodyH * 0.5f, -o), new Vector3(w, bodyH, w * 0.4f), tint, floors, style);
                FacadePart(root, "WingS", new Vector3(0, lobbyH + bodyH * 0.5f, o), new Vector3(w, bodyH, w * 0.4f), tint, floors, style);
                FacadePart(root, "WingW", new Vector3(-o, lobbyH + bodyH * 0.5f, 0), new Vector3(w * 0.4f, bodyH, w * 0.4f), tint, floors, (style + 1) % 4);
                FacadePart(root, "WingE", new Vector3(o, lobbyH + bodyH * 0.5f, 0), new Vector3(w * 0.4f, bodyH, w * 0.4f), tint, floors, (style + 1) % 4);
            }
            else
            {
                // Stepped setbacks on taller bodies.
                float lower = bodyH * (h > 40f ? 0.66f : 1f);
                FacadePart(root, "BodyLower", new Vector3(0, lobbyH + lower * 0.5f, 0), new Vector3(w, lower, w), tint, floors, style);
                if (lower < bodyH)
                    FacadePart(root, "BodyUpper", new Vector3(0, lobbyH + lower + (bodyH - lower) * 0.5f, 0),
                        new Vector3(w * 0.72f, bodyH - lower, w * 0.72f), tint, Mathf.Max(2, floors - 2), (style + 1) % 4);
            }

            // Perimeter ledge + mechanical penthouse.
            Part(root, "Ledge", new Vector3(0, h - 0.2f, 0), new Vector3(w * 1.04f, 0.4f, w * 1.04f), stone);
            Part(root, "Penthouse", new Vector3(w * 0.18f, h + 0.9f, -w * 0.16f), new Vector3(w * 0.34f, 1.8f, w * 0.3f), metal);
            for (int i = 0; i < 3; i++)
                Part(root, "HVAC", new Vector3(-w * 0.24f + i * w * 0.18f, h + 0.45f, w * 0.2f),
                    new Vector3(w * 0.12f, 0.7f, w * 0.12f), metal, PrimitiveType.Cylinder);

            if (h > 44f)
            {
                // Helipad for taller towers.
                Part(root, "Helipad", new Vector3(0, h + 0.45f, 0), new Vector3(w * 0.5f, 0.12f, w * 0.5f),
                    CityVisualPalette.Awning(new Color(0.25f, 0.28f, 0.3f)), PrimitiveType.Cylinder);
            }
            // Radio antenna / water tower variants.
            if (variant == 2 && h > 28f)
                Part(root, "Antenna", new Vector3(0, h + 2.6f, 0), new Vector3(0.12f, 2.6f, 0.12f), metal, PrimitiveType.Cylinder);
            else if (variant == 1)
                Part(root, "WaterTower", new Vector3(w * 0.26f, h + 1.8f, w * 0.2f), new Vector3(0.8f, 1.2f, 0.8f), metal, PrimitiveType.Cylinder);
        }
    }
}
