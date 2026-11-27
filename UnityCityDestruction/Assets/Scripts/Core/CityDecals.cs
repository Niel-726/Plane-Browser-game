using UnityEngine;
using UnityEngine.Rendering;

namespace CityDestruction.Core
{
    /// <summary>
    /// Pooled, GPU-instanced scorch / crack / impact decals (plan P1-P2).
    /// One instanced draw, at most 64 visible quads, no per-decal GameObjects.
    /// </summary>
    public sealed class CityDecals : MonoBehaviour
    {
        public const int MaxDecals = 64;
        public static CityDecals Instance { get; private set; }

        readonly Matrix4x4[] matrices = new Matrix4x4[MaxDecals];
        readonly Vector4[] colors = new Vector4[MaxDecals];
        MaterialPropertyBlock block; // created in Awake — native object cannot be made in a field initializer
        static Mesh quad;
        static Material material;
        int count;
        int cursor;

        void Awake()
        {
            Instance = this;
            block = new MaterialPropertyBlock();
            quad = Resources.Load<Mesh>("DecalQuad");
            material = Resources.Load<Material>("CityDecalInstanced");
            if (material != null && !material.enableInstancing)
            {
                // Do not mutate the asset: clone so the editor asset stays clean.
                material = Object.Instantiate(material);
                material.enableInstancing = true;
            }
            if (material == null)
            {
                var shader = Shader.Find("City/DecalInstanced");
                if (shader != null) material = new Material(shader) { name = "CityDecalInstanced_Runtime", enableInstancing = true };
            }
        }

        void OnDestroy() { if (Instance == this) Instance = null; }

        public static void Spawn(Vector3 position, Color color, float size = 2f)
        {
            if (Instance == null || material == null) return;
            var i = Instance.cursor % MaxDecals;
            Instance.cursor++;
            Instance.colors[i] = color;
            Instance.matrices[i] = Matrix4x4.TRS(position, Quaternion.Euler(90f, 0f, 0f), new Vector3(size, size, 1f));
            if (Instance.count < MaxDecals) Instance.count++;
        }

        void LateUpdate()
        {
            if (count <= 0 || material == null) return;
            block.SetVectorArray("_DecalColor", colors);
            // Unity 6.6: Graphics.DrawMeshInstanced is obsolete; RenderMeshInstanced
            // takes a RenderParams struct describing shadows/layer/probes.
            var rp = new RenderParams(material)
            {
                matProps = block,
                shadowCastingMode = ShadowCastingMode.Off,
                receiveShadows = false,
                layer = gameObject.layer,
                lightProbeUsage = LightProbeUsage.Off,
            };
            Graphics.RenderMeshInstanced(rp, quad ?? BuiltinQuad(), 0, matrices, count);
        }

        static Mesh BuiltinQuad()
        {
            // Fallback only; the editor scene builder assets the Resources quad.
            var go = GameObject.CreatePrimitive(PrimitiveType.Quad);
            var mesh = go.GetComponent<MeshFilter>().sharedMesh;
            Object.Destroy(go);
            quad = mesh;
            return mesh;
        }
    }
}
