using System.Collections.Generic;
using UnityEngine;

namespace CityDestruction.Core
{
    /// <summary>
    /// Shared runtime materials for the procedural city. Every primitive uses a
    /// cached instanced material instead of allocating one per object, and the
    /// shader prefers URP Lit (with a Standard fallback for built-in projects).
    /// A small generated facade texture gives every storey real window bays
    /// without spawning individual window meshes.
    /// </summary>
    public static class CityVisualPalette
    {
        static readonly Dictionary<string, Material> cache = new Dictionary<string, Material>();
        static Shader lit;
        static Texture2D facadeTexture;
        static Mesh coneMesh;

        public static Shader Lit
        {
            get
            {
                if (lit == null)
                {
                    lit = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
                    if (lit == null)
                        Debug.LogError("CityVisualPalette: no lit shader found (URP Lit / Standard). Check the project's render pipeline.");
                }
                return lit;
            }
        }

        public static Material Get(
            Color color,
            float smoothness = 0.25f,
            float metallic = 0f,
            bool transparent = false,
            bool emissive = false)
        {
            string key = $"{color.r:F3}|{color.g:F3}|{color.b:F3}|{smoothness:F2}|{metallic:F2}|{(transparent ? 1 : 0)}|{(emissive ? 1 : 0)}";
            if (cache.TryGetValue(key, out Material hit) && hit != null) return hit;

            var mat = new Material(Lit) { enableInstancing = true };
            SetColor(mat, color);
            if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", smoothness);
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", metallic);
            if (transparent) ConfigureTransparent(mat);
            if (emissive && mat.HasProperty("_EmissionColor"))
            {
                mat.EnableKeyword("_EMISSION");
                mat.SetColor("_EmissionColor", color * 2.2f);
            }
            cache[key] = mat;
            return mat;
        }

        public static Material Concrete(Color c) => Get(c, 0.22f, 0.02f);
        public static Material Metal(Color c) => Get(c, 0.58f, 0.62f);
        public static Material Glass(Color c) => Get(c, 0.86f, 0.32f);
        public static Material Water(Color c) => Get(c, 0.88f, 0.14f, transparent: true);
        public static Material Beacon(Color c) => Get(c, 0.4f, 0f, emissive: true);

        public static Material Lot() => Get(new Color(0.33f, 0.34f, 0.33f), 0.24f, 0.02f);
        static Material sidewalkMaterial;
        public static Material Sidewalk()
        {
            if (sidewalkMaterial != null) return sidewalkMaterial;
            var shader = Shader.Find("City/Sidewalk") ?? Lit;
            sidewalkMaterial = new Material(shader) { name = "City_Sidewalk", enableInstancing = true };
            return sidewalkMaterial;
        }
        public static Material Curb() => Get(new Color(0.5f, 0.5f, 0.47f), 0.4f, 0.02f);
        public static Material DarkGlass() => Get(new Color(0.09f, 0.16f, 0.2f), 0.86f, 0.34f);
        public static Material Awning(Color c) => Get(c, 0.4f, 0.05f);
        static readonly Dictionary<Color, Material> foliageCache = new Dictionary<Color, Material>();
        public static Material Foliage(Color c)
        {
            if (foliageCache.TryGetValue(c, out var cached)) return cached;
            var shader = Shader.Find("City/Foliage");
            if (shader == null) return Get(c, 0.7f, 0f);
            var mat = new Material(shader) { name = "City_Foliage", enableInstancing = true };
            mat.SetColor("_BaseColor", c);
            foliageCache[c] = mat;
            return mat;
        }

        static Material waterMaterial;
        public static Material Water()
        {
            if (waterMaterial != null) return waterMaterial;
            var shader = Shader.Find("City/Water") ?? Lit;
            waterMaterial = new Material(shader) { name = "City_Water", enableInstancing = true };
            return waterMaterial;
        }

        static Material roadMaterial;
        static readonly MaterialPropertyBlock roadBlock = new MaterialPropertyBlock();
        public static void ApplyRoad(Renderer renderer, int mask)
        {
            if (renderer == null) return;
            renderer.GetPropertyBlock(roadBlock);
            roadBlock.SetFloat("_RoadMask", mask);
            renderer.SetPropertyBlock(roadBlock);
        }

        public static Material Road()
        {
            if (roadMaterial != null) return roadMaterial;
            var shader = Shader.Find("City/Road") ?? Lit;
            roadMaterial = new Material(shader) { name = "City_Road_Master", enableInstancing = true };
            return roadMaterial;
        }

        static Material facadeMaterial;
        static bool facadeOwned;
        static readonly MaterialPropertyBlock facadeBlock = new MaterialPropertyBlock();

        /// <summary>ONE facade master material. Per-building tint, storey count and
        /// damage are passed through a MaterialPropertyBlock so no material clones
        /// are created and SRP Batcher / instancing still work.</summary>
        public static Material Facade()
        {
            if (facadeMaterial != null) return facadeMaterial;
            // A Resources material survives shader stripping in player builds.
            facadeMaterial = Resources.Load<Material>("CityFacadeMaster");
            if (facadeMaterial != null) return facadeMaterial;

            var shader = Shader.Find("City/FacadeInstanced");
            if (shader == null)
                Debug.LogError("CityVisualPalette: 'City/FacadeInstanced' not found — add it to Always Included Shaders or run City/Build Scene (creates Resources/CityFacadeMaster.mat). Falling back to URP Lit; facade tints and damage will not render.");
            facadeMaterial = new Material(shader != null ? shader : Lit)
            { name = "City_Facade_Master", enableInstancing = true };
            facadeOwned = true;
            if (facadeMaterial.HasProperty("_BaseMap")) facadeMaterial.SetTexture("_BaseMap", FacadeTexture());
            return facadeMaterial;
        }

        public static void ApplyFacade(Renderer renderer, Color tint, int floors, float damage = 0f, int style = 0)
        {
            if (renderer == null) return;
            renderer.GetPropertyBlock(facadeBlock);
            facadeBlock.SetColor("_Tint", tint);
            facadeBlock.SetFloat("_Floors", Mathf.Max(1, floors));
            facadeBlock.SetFloat("_DamageAmount", Mathf.Clamp01(damage));
            facadeBlock.SetFloat("_FacadeIndex", Mathf.Clamp(style, 0, 3));
            renderer.SetPropertyBlock(facadeBlock);
        }

        static void SetColor(Material mat, Color c)
        {
            mat.color = c;
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", c);
        }

        static void ConfigureTransparent(Material mat)
        {
            if (mat.HasProperty("_Surface"))
            {
                // URP Lit
                mat.SetFloat("_Surface", 1f);
                mat.SetFloat("_Blend", 0f);
                mat.SetFloat("_ZWrite", 0f);
                mat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            }
            else
            {
                // Built-in Standard fallback
                mat.SetFloat("_Mode", 3f);
                mat.SetInt("_SrcBlend", (int)UnityEngine.Rendering.BlendMode.SrcAlpha);
                mat.SetInt("_DstBlend", (int)UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha);
                mat.SetInt("_ZWrite", 0);
                mat.EnableKeyword("_ALPHABLEND_ON");
            }
            mat.SetOverrideTag("RenderType", "Transparent");
            mat.renderQueue = (int)UnityEngine.Rendering.RenderQueue.Transparent;
            mat.SetShaderPassEnabled("ShadowCaster", false);
        }

        public static Texture2D FacadeTexture()
        {
            if (facadeTexture != null) return facadeTexture;
            const int S = 512, H = S / 2;
            var tex = new Texture2D(S, S, TextureFormat.RGBA32, true)
            {
                name = "CityFacadeAtlas4",
                wrapMode = TextureWrapMode.Repeat,
                filterMode = FilterMode.Bilinear,
                anisoLevel = 8,
            };

            // Four styles: warm concrete, brushed steel, tinted glass, brick.
            var walls = new[]
            {
                new Color(0.52f, 0.47f, 0.4f),
                new Color(0.4f, 0.45f, 0.5f),
                new Color(0.17f, 0.27f, 0.33f),
                new Color(0.45f, 0.28f, 0.22f),
            };
            var slabs = new[]
            {
                new Color(0.36f, 0.33f, 0.29f),
                new Color(0.28f, 0.32f, 0.36f),
                new Color(0.11f, 0.18f, 0.22f),
                new Color(0.3f, 0.19f, 0.15f),
            };
            int[] bays = { 2, 3, 2, 4 };
            var frame = new Color(0.14f, 0.16f, 0.18f);
            var litGlass = new Color(0.98f, 0.84f, 0.58f);
            var darkGlass = new Color(0.16f, 0.26f, 0.32f);

            for (int style = 0; style < 4; style++)
            {
                int ox = (style % 2) * H, oy = (style / 2) * H;
                for (int y = 0; y < H; y++)
                {
                    float v = (y + 0.5f) / H;
                    for (int x = 0; x < H; x++)
                    {
                        float u = (x + 0.5f) / H;
                        Color c = v < 0.12f ? slabs[style] : walls[style];
                        if (style == 3 && (v < 0.035f || u < 0.02f || u > 0.98f))
                            c = slabs[style]; // brick mortar course
                        if (v >= 0.2f && v <= 0.9f)
                        {
                            float bay = (u * bays[style]) % 1f;
                            float inset = style == 2 ? 0.06f : 0.12f;
                            if (bay > inset && bay < 1f - inset)
                            {
                                bool lit = ((x / 13) + (y / 19) + style) % 5 == 0;
                                c = Color.Lerp(darkGlass, litGlass, lit ? 0.9f : 0f);
                                if (Mathf.Abs(bay - 0.5f) < 0.02f || v < 0.26f || v > 0.84f) c = frame;
                            }
                            else c = frame;
                        }
                        tex.SetPixel(ox + x, oy + y, c);
                    }
                }
            }
            tex.Apply(true, true);
            facadeTexture = tex;
            return tex;
        }

        /// <summary>Unity has no cone primitive. One shared low-poly cone keeps
        /// every spire identical and costs a single mesh asset.</summary>
        public static Mesh Cone()
        {
            if (coneMesh != null) return coneMesh;
            const int segments = 12;
            var verts = new Vector3[segments + 2];
            var uvs = new Vector2[verts.Length];
            verts[0] = new Vector3(0f, 0.5f, 0f); // apex
            uvs[0] = new Vector2(0.5f, 1f);
            for (int i = 0; i < segments; i++)
            {
                float a = (i / (float)segments) * Mathf.PI * 2f;
                verts[i + 1] = new Vector3(Mathf.Cos(a) * 0.5f, -0.5f, Mathf.Sin(a) * 0.5f);
                uvs[i + 1] = new Vector2(i / (float)segments, 0f);
            }
            verts[segments + 1] = Vector3.down * 0.5f; // base centre
            uvs[segments + 1] = new Vector2(0.5f, 0.5f);

            var tris = new int[segments * 6];
            for (int i = 0; i < segments; i++)
            {
                int next = (i + 1) % segments;
                // Reverse winding so side faces point outward.
                tris[i * 6] = 0; tris[i * 6 + 1] = next + 1; tris[i * 6 + 2] = i + 1;
                tris[i * 6 + 3] = segments + 1; tris[i * 6 + 4] = i + 1; tris[i * 6 + 5] = next + 1;
            }
            coneMesh = new Mesh { name = "CitySpireCone", vertices = verts, triangles = tris, uv = uvs };
            coneMesh.RecalculateNormals();
            coneMesh.RecalculateBounds();
            return coneMesh;
        }

        public static void ReleaseAll()
        {
            foreach (var mat in cache.Values)
                if (mat != null) Object.Destroy(mat);
            cache.Clear();
            if (roadMaterial != null) Object.Destroy(roadMaterial);
            roadMaterial = null;
            if (waterMaterial != null) Object.Destroy(waterMaterial);
            waterMaterial = null;
            if (sidewalkMaterial != null) Object.Destroy(sidewalkMaterial);
            sidewalkMaterial = null;
            foreach (var mat in foliageCache.Values) if (mat != null) Object.Destroy(mat);
            foliageCache.Clear();
            if (facadeOwned && facadeMaterial != null) Object.Destroy(facadeMaterial);
            facadeMaterial = null;
            facadeOwned = false;
            if (facadeTexture != null) Object.Destroy(facadeTexture);
            facadeTexture = null;
            if (coneMesh != null) Object.Destroy(coneMesh);
            coneMesh = null;
            lit = null;
        }
    }
}
