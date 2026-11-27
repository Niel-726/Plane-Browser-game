using UnityEngine;

namespace CityDestruction.Core
{
    /// <summary>
    /// Cheap runtime LOD for procedurally spawned core buildings (plan P1).
    /// L0 = full kit, L1 = single body box, L2 = distant silhouette box.
    /// Roof outline and height are preserved across every level.
    /// </summary>
    public static class CityLOD
    {
        static Mesh boxMesh;
        static Mesh Box()
        {
            if (boxMesh != null) return boxMesh;
            var temp = GameObject.CreatePrimitive(PrimitiveType.Cube);
            boxMesh = Object.Instantiate(temp.GetComponent<MeshFilter>().sharedMesh);
            Object.Destroy(temp);
            return boxMesh;
        }

        public static void Apply(GameObject building, float width, float height, Material facade, Color tint, int floors, int style = 0)
        {
            if (building == null) return;
            var group = building.AddComponent<LODGroup>();
            group.fadeMode = LODFadeMode.None;

            var full = building.GetComponentsInChildren<Renderer>(true);
            var visual = new GameObject("LOD_Body");
            visual.transform.SetParent(building.transform, false);
            visual.transform.localPosition = new Vector3(0f, height * 0.5f, 0f);
            visual.transform.localScale = new Vector3(width, height, width);
            var r1 = visual.AddComponent<MeshRenderer>();
            r1.sharedMaterial = facade;
            visual.AddComponent<MeshFilter>().sharedMesh = Box();

            var far = new GameObject("LOD_Silhouette");
            far.transform.SetParent(building.transform, false);
            far.transform.localPosition = visual.transform.localPosition;
            far.transform.localScale = visual.transform.localScale;
            var r2 = far.AddComponent<MeshRenderer>();
            r2.sharedMaterial = facade;
            far.AddComponent<MeshFilter>().sharedMesh = Box();

            // Thresholds are screen-height fractions. The play camera sits
            // ~220m from 12-60m buildings (fraction ~0.05-0.25), so the old
            // 0.078 threshold switched almost everything to the plain box LOD.
            // Keep the full kit until the building is genuinely small on screen.
            group.SetLODs(new[]
            {
                new LOD(0.015f, full),
                new LOD(0.06f, new[] { r1 }),
                new LOD(0.30f, new[] { r2 }),
            });
            // Simplified levels still carry the building's facade identity.
            CityVisualPalette.ApplyFacade(r1, tint, floors, 0f, style);
            CityVisualPalette.ApplyFacade(r2, tint, floors, 0f, style);
            group.RecalculateBounds();
        }
    }
}
