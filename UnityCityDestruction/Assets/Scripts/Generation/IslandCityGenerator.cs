using System.Collections.Generic;
using UnityEngine;
using CityDestruction.Buildings;
using CityDestruction.Core;
using CityDestruction.Managers;

namespace CityDestruction.Generation
{
    /// <summary>
    /// Procedural island city. Grid -> island mask -> beach ring -> road grid ->
    /// 3 zones -> parks -> landmarks -> buildings/props. Central cross + ring
    /// road stay low for clear flight paths.
    ///
    /// Visuals are built from cached URP materials and a procedural facade
    /// module, so the prototype has real window grids, stepped towers, roof
    /// gear, a distant skyline band and translucent water without external art.
    /// </summary>
    public class IslandCityGenerator : MonoBehaviour
    {
        [Header("Grid")]
        public int gridSize = 64;
        public float cellSize = 12f;
        public int seed = 12345;

        [Header("Refs")]
        public CityDestructionManager cityManager;
        public BuildingConfigSO smallConfig, midConfig, skyscraperConfig, landmarkConfig;

        [Header("Prefabs (optional — procedural visuals used if null)")]
        public GameObject buildingPrefab, palmPrefab, treePrefab, landmarkPrefabs;
        public GameObject[] landmarkPrefabArray;

        [Header("Palette")]
        public Color sandColor = new Color(0.55f, 0.5f, 0.42f);
        public Color waterColor = new Color(0.18f, 0.44f, 0.62f);
        public Color roadColor = new Color(0.36f, 0.43f, 0.49f);
        public Color parkColor = new Color(0.40f, 0.73f, 0.42f);

        [Header("Distant World")]
        public bool buildDistantSkyline = true;
        public int skylineTowers = 64;

        GridCell[,] grid;
        System.Random rng;

        // Landmark footprints: (gridX, gridZ, w, d)
        // Footprints are kept off x/z % 8 road columns and rows so a landmark
        // never occupies the carriageway.
        readonly (int x, int z, int w, int d)[] landmarks =
        {
            (18, 19, 3, 3), // Harbour Tower
            (34, 43, 3, 3), // Dragon Spire (was x=32, a road column)
            (49, 18, 2, 3), // Diner Megabuilding (was x=48, a road column)
        };

        void Start()
        {
            rng = new System.Random(seed);
            // Wrap generation in the profiler marker so the city build cost is
            // visible in the Profiler timeline during QA.
            if (CityProfiler.Instance != null)
            {
                using (CityProfiler.Instance.CityMarker.Auto())
                {
                    GenerateGrid();
                    BuildWorld();
                }
            }
            else
            {
                GenerateGrid();
                BuildWorld();
            }

            int structures = 0;
            if (grid != null)
                for (int x = 0; x < gridSize; x++)
                for (int z = 0; z < gridSize; z++)
                {
                    var t = grid[x, z].type;
                    if (t == GridCellType.Building_Small || t == GridCellType.Building_Mid
                        || t == GridCellType.Building_Skyscraper || t == GridCellType.Landmark) structures++;
                }
            Debug.Log($"[CityGen] grid={gridSize}x{gridSize} cell={cellSize} structures={structures} camera={(Camera.main != null ? Camera.main.transform.position.ToString() : "none")}");
        }

        static int paletteUsers;

        void Awake() => paletteUsers++;

        void OnDestroy()
        {
            // Additive scenes may have more than one generator; only the last
            // one out should tear down the shared palette.
            if (--paletteUsers <= 0)
            {
                paletteUsers = 0;
                CityVisualPalette.ReleaseAll();
            }
        }

        // ---------- 1. Grid generation (pure data, testable) ----------
        public GridCell[,] GenerateGrid()
        {
            grid = new GridCell[gridSize, gridSize];
            int c = gridSize / 2;

            for (int x = 0; x < gridSize; x++)
            for (int z = 0; z < gridSize; z++)
            {
                float wx = (x - c) * cellSize, wz = (z - c) * cellSize;
                float dist = Mathf.Sqrt((x - c) * (x - c) + (z - c) * (z - c)) / c;
                float noise = Perlin(x * 0.08f, z * 0.08f);
                float mask = noise * (1f - dist * dist);

                GridCellType type;
                if (mask < 0.18f) type = GridCellType.DeepWater;
                else if (mask < 0.28f) type = GridCellType.Water;
                else if (mask < 0.36f) type = GridCellType.SandBeach;
                else type = GridCellType.Empty;

                bool isCentral = Mathf.Abs(x - c) <= 1 || Mathf.Abs(z - c) <= 1;
                bool isRing = Mathf.Abs(dist - 0.45f) < 0.03f;
                if (type == GridCellType.Empty && (x % 8 == 0 || z % 8 == 0 || isCentral || isRing))
                    type = GridCellType.Road;

                CityZone zone = dist < 0.30f ? CityZone.Financial
                              : dist < 0.60f ? CityZone.Commercial
                              : CityZone.Residential;

                if (type == GridCellType.Empty && Perlin(x * 0.15f, z * 0.15f) > 0.72f)
                    type = GridCellType.Park;

                grid[x, z] = new GridCell
                {
                    type = type, zone = zone,
                    worldPos = new Vector3(wx, 0f, wz),
                    color = ZoneColor(zone),
                };
            }

            foreach (var (lx, lz, lw, ld) in landmarks)
            {
                // Find a whole footprint clear of roads and water. Placing a
                // landmark cell-by-cell used to let it sit on a road strip and
                // block the route through the city.
                var spot = FindClearFootprint(lx, lz, lw, ld);
                if (!spot.HasValue) continue;
                int ox = spot.Value.x, oz = spot.Value.z;
                for (int x = ox; x < ox + lw && x < gridSize; x++)
                for (int z = oz; z < oz + ld && z < gridSize; z++)
                {
                    var cell = grid[x, z];
                    cell.type = GridCellType.Landmark;
                    cell.height = 55f;
                    grid[x, z] = cell;
                }
            }

            for (int x = 0; x < gridSize; x++)
            for (int z = 0; z < gridSize; z++)
            {
                var cell = grid[x, z];
                if (cell.type != GridCellType.Empty) continue;
                float density = cell.zone switch
                {
                    CityZone.Financial => 0.75f,
                    CityZone.Commercial => 0.65f,
                    _ => 0.55f,
                };
                if (rng.NextDouble() > density) continue;

                float h = ZoneHeight(cell.zone) * (0.6f + Perlin(x * 0.2f, z * 0.2f) * 0.8f);

                float dist = Mathf.Sqrt((x - c) * (x - c) + (z - c) * (z - c)) / c;
                bool nearFlightPath = Mathf.Abs(x - c) <= 3 || Mathf.Abs(z - c) <= 3 || Mathf.Abs(dist - 0.45f) < 0.08f;
                if (nearFlightPath) h = Mathf.Min(h, 12f);
                if (h < 6f) continue;

                cell.type = cell.zone switch
                {
                    CityZone.Financial => GridCellType.Building_Skyscraper,
                    CityZone.Commercial => GridCellType.Building_Mid,
                    _ => GridCellType.Building_Small,
                };
                cell.height = h;
                cell.color = ZoneColor(cell.zone);
                grid[x, z] = cell;
            }
            return grid;
        }

        /// <summary>Search outward from a preferred landmark location for a
        /// footprint that contains no road/water/beach cells.</summary>
        (int x, int z)? FindClearFootprint(int sx, int sz, int w, int d)
        {
            for (int radius = 0; radius <= 6; radius++)
            {
                for (int dx = -radius; dx <= radius; dx++)
                for (int dz = -radius; dz <= radius; dz++)
                {
                    if (Mathf.Abs(dx) != radius && Mathf.Abs(dz) != radius) continue;
                    int x = sx + dx, z = sz + dz;
                    if (x < 0 || z < 0 || x + w >= gridSize || z + d >= gridSize) continue;
                    bool clear = true;
                    for (int i = 0; i < w && clear; i++)
                    for (int j = 0; j < d; j++)
                    {
                        var t = grid[x + i, z + j].type;
                        if (t == GridCellType.Road || t == GridCellType.DeepWater
                            || t == GridCellType.Water || t == GridCellType.SandBeach)
                        { clear = false; break; }
                    }
                    if (clear) return (x, z);
                }
            }
            return null;
        }

        int RoadNeighbourMask(int x, int z)
        {
            int mask = 0;
            if (z > 0 && grid[x, z - 1].type == GridCellType.Road) mask |= 1;
            if (x < gridSize - 1 && grid[x + 1, z].type == GridCellType.Road) mask |= 2;
            if (z < gridSize - 1 && grid[x, z + 1].type == GridCellType.Road) mask |= 4;
            if (x > 0 && grid[x - 1, z].type == GridCellType.Road) mask |= 8;
            return mask;
        }

        // ---------- 2. World building ----------
        void BuildWorld()
        {
            float span = gridSize * cellSize;

            // Animated water with shore foam and specular finish.
            SpawnBox(new Vector3(0, -1f, 0), new Vector3(span * 1.6f, 2f, span * 1.6f),
                waterColor, "Ocean", CityVisualPalette.Water());

            // Concrete city ground with a raised seawall promenade at the edge.
            SpawnBox(new Vector3(0, 0.1f, 0), new Vector3(span, 0.4f, span),
                sandColor, "IslandBase", CityVisualPalette.Lot());
            float edge = span * 0.5f - cellSize * 0.5f;
            for (int i = 0; i < gridSize; i++)
            {
                float p = -edge + i * cellSize;
                SpawnBox(new Vector3(p, 0.75f, -edge - cellSize * 0.5f), new Vector3(cellSize, 1.5f, 1.2f), sandColor, "Seawall", CityVisualPalette.Curb());
                SpawnBox(new Vector3(p, 0.75f, edge + cellSize * 0.5f), new Vector3(cellSize, 1.5f, 1.2f), sandColor, "Seawall", CityVisualPalette.Curb());
                SpawnBox(new Vector3(-edge - cellSize * 0.5f, 0.75f, p), new Vector3(1.2f, 1.5f, cellSize), sandColor, "Seawall", CityVisualPalette.Curb());
                SpawnBox(new Vector3(edge + cellSize * 0.5f, 0.75f, p), new Vector3(1.2f, 1.5f, cellSize), sandColor, "Seawall", CityVisualPalette.Curb());
            }
            for (int x = 0; x < gridSize; x++)
            for (int z = 0; z < gridSize; z++)
            {
                var cell = grid[x, z];
                int roadMask = RoadNeighbourMask(x, z);
                if (cell.type != GridCellType.Road && roadMask != 0)
                    CityStreetKit.BuildSidewalks(transform, cell.worldPos, cellSize, roadMask);
                switch (cell.type)
                {
                    case GridCellType.Road:
                        CityStreetKit.BuildRoad(transform, cell.worldPos, cellSize, roadMask);
                        CityStreetKit.AddFurniture(transform, cell.worldPos, cellSize, roadMask, rng);
                        break;
                    case GridCellType.Park:
                        CityNatureKit.BuildPark(transform, cell.worldPos, cellSize, rng, treePrefab);
                        break;
                    case GridCellType.SandBeach:
                        if (rng.NextDouble() < 0.3) SpawnTree(cell.worldPos, palmPrefab, true);
                        break;
                    case GridCellType.Building_Small:
                    case GridCellType.Building_Mid:
                    case GridCellType.Building_Skyscraper:
                    case GridCellType.Landmark:
                        SpawnBuilding(cell);
                        break;
                }
            }

            if (buildDistantSkyline) BuildDistantSkyline(span);
        }

        void SpawnBuilding(GridCell cell)
        {
            var cfg = cell.type switch
            {
                GridCellType.Building_Skyscraper => skyscraperConfig,
                GridCellType.Building_Mid => midConfig,
                GridCellType.Landmark => landmarkConfig,
                _ => smallConfig,
            };

            int style = Mathf.Abs((int)(cell.worldPos.x * 3f + cell.worldPos.z * 5f)) % 4;
            Color palette = style switch
            {
                0 => new Color(0.72f, 0.65f, 0.55f), // warm concrete
                1 => new Color(0.56f, 0.62f, 0.68f), // brushed steel
                2 => new Color(0.36f, 0.55f, 0.64f), // tinted glass
                _ => new Color(0.68f, 0.46f, 0.38f), // brick
            };

            GameObject go;
            if (buildingPrefab != null && cell.type != GridCellType.Landmark)
            {
                go = Instantiate(buildingPrefab, cell.worldPos, Quaternion.identity);
                go.transform.localScale = new Vector3(cellSize * 0.7f, cell.height, cellSize * 0.7f);
                go.AddComponent<BoxCollider>();
                var rb = go.AddComponent<Rigidbody>();
                rb.isKinematic = true;
                rb.useGravity = false;
            }
            else
            {
                // Parent stays at unit scale so rubble/detail children are not
                // stretched by the building's height.
                go = new GameObject($"Building_{cell.type}_{cell.worldPos.x:F0}_{cell.worldPos.z:F0}");
                go.transform.position = cell.worldPos;
                var col = go.AddComponent<BoxCollider>();
                float w = cellSize * 0.7f;
                col.size = new Vector3(w, cell.height, w);
                col.center = new Vector3(0, cell.height * 0.5f, 0);
                var rb = go.AddComponent<Rigidbody>();
                rb.isKinematic = true;
                rb.useGravity = false;

                var visual = new GameObject("Visual");
                visual.transform.SetParent(go.transform, false);
                BuildProceduralMass(visual.transform, cell, w, palette, style);
            }

            var building = go.AddComponent<Building>();
            int initFloors = Mathf.Max(2, Mathf.RoundToInt(cell.height / 3.6f));
            building.Init(cfg, palette, initFloors);
            CityVisibility.Register(go);
            CityLOD.Apply(go, cellSize * 0.7f, cell.height, CityVisualPalette.Facade(), palette, initFloors, style);
            if (cityManager != null) cityManager.RegisterBuilding(building);
        }

        /// <summary>Structural detail is a handful of primitives, not hundreds:
        /// facades come from the tiled material, so only silhouette pieces need
        /// real geometry.</summary>
        void BuildProceduralMass(Transform root, GridCell cell, float w, Color palette, int style)
        {
            float h = cell.height;
            int floors = Mathf.Max(2, Mathf.RoundToInt(h / 3.6f));
            Color tint = Color.Lerp(cell.color, Color.white, 0.45f);
            // ONE master material; tint/storeys/damage are per-renderer overrides.
            var wall = CityVisualPalette.Facade();
            var upperWall = wall;
            Color upperTint = Color.Lerp(tint, Color.white, 0.12f);
            int upperFloors = Mathf.Max(2, floors / 2);
            var stone = CityVisualPalette.Concrete(new Color(0.58f, 0.62f, 0.66f));
            var metal = CityVisualPalette.Metal(new Color(0.34f, 0.38f, 0.42f));
            var localRng = new System.Random((int)(cell.worldPos.x * 31f + cell.worldPos.z * 17f + 9999f));

            if (cell.type == GridCellType.Landmark)
            {
                float drumTop = h * 0.56f;
                float domeR = w * 0.45f;
                float domeY = drumTop + domeR * 0.75f;
                float spireH = w * 0.9f;
                float spireY = domeY + domeR + spireH * 0.5f;
                // Circular plinth + cornice rings: the round language stays
                // continuous all the way from the ground into the dome.
                SpawnLocal(root, new Vector3(0, 0.6f, 0), new Vector3(w * 1.35f, 0.6f, w * 1.35f), stone, "Plinth", PrimitiveType.Cylinder);
                SetFacade(SpawnLocal(root, new Vector3(0, h * 0.28f, 0), new Vector3(w * 1.05f, h * 0.28f, w * 1.05f), wall, "Drum", PrimitiveType.Cylinder), tint, floors);
                SpawnLocal(root, new Vector3(0, h * 0.06f, 0), new Vector3(w * 1.16f, 0.16f, w * 1.16f), stone, "CorniceLower", PrimitiveType.Cylinder);
                SpawnLocal(root, new Vector3(0, drumTop - 0.2f, 0), new Vector3(w * 1.12f, 0.16f, w * 1.12f), stone, "CorniceUpper", PrimitiveType.Cylinder);
                SpawnLocal(root, new Vector3(0, domeY, 0), new Vector3(w * 0.9f, domeR, w * 0.9f),
                    CityVisualPalette.Metal(cell.color), "Dome", PrimitiveType.Sphere);
                SpawnMesh(root, new Vector3(0, spireY, 0), new Vector3(w * 0.3f, spireH, w * 0.3f),
                    CityVisualPalette.Metal(new Color(0.78f, 0.66f, 0.36f)), "Spire", CityVisualPalette.Cone());
                SpawnLocal(root, new Vector3(0, spireY + spireH * 0.5f + 0.3f, 0), new Vector3(0.45f, 0.45f, 0.45f),
                    CityVisualPalette.Beacon(new Color(1f, 0.78f, 0.32f)), "Lantern", PrimitiveType.Sphere);
                return;
            }

            // Non-landmark buildings use the architectural kit: lobby, varied
            // footprint, recessed floors and mechanical roof, all children of
            // Visual so Building/CityDestructionManager still own destruction.
            if (cell.type != GridCellType.Landmark)
            {
                int variant = Mathf.Abs((int)(cell.worldPos.x * 7f + cell.worldPos.z * 13f)) % 3;
                CityArchitecture.Build(root, w, h, palette, floors, variant, style);
                return;
            }

            if (cell.type == GridCellType.Building_Skyscraper)
            {
                float lower = h * 0.62f, upper = h * 0.38f;
                SetFacade(SpawnLocal(root, new Vector3(0, lower * 0.5f, 0), new Vector3(w, lower, w), wall, "LowerTier"), tint, floors);
                SetFacade(SpawnLocal(root, new Vector3(0, lower + upper * 0.5f, 0), new Vector3(w * 0.72f, upper, w * 0.72f), upperWall, "UpperTier"), upperTint, upperFloors);
                // Shoulder band turns the setback into deliberate stepped massing.
                SpawnLocal(root, new Vector3(0, lower, 0), new Vector3(w * 1.06f, 0.5f, w * 1.06f), stone, "ShoulderBand");
                SpawnLocal(root, new Vector3(0, h + 0.15f, 0), new Vector3(w * 0.76f, 0.3f, w * 0.76f), stone, "RoofDeck");
                for (int sx = -1; sx <= 1; sx += 2)
                for (int sz = -1; sz <= 1; sz += 2)
                    SpawnLocal(root, new Vector3(sx * w * 0.33f, h + 0.8f, sz * w * 0.33f), new Vector3(0.6f, 1.6f, 0.6f), stone, "ParapetPost");
                SpawnLocal(root, new Vector3(0, h + 0.32f, 0), new Vector3(1.8f, 0.55f, 1.4f), metal, "ServiceHatch");
                for (int i = 0; i < 3; i++)
                    SpawnLocal(root, new Vector3(-w * 0.2f + i * 0.9f, h + 0.55f, w * 0.22f),
                        new Vector3(0.5f, 0.3f, 0.5f), metal, "Vent", PrimitiveType.Cylinder);
                if (localRng.NextDouble() > 0.55f)
                {
                    SpawnLocal(root, new Vector3(0, h + 0.42f, -w * 0.2f), new Vector3(w * 0.4f, 0.2f, w * 0.3f),
                        CityVisualPalette.Get(new Color(0.3f, 0.52f, 0.32f), 0.8f, 0f), "RoofGarden");
                }
                // Cylinder.scale.y is half-height: 2.4 gives a 4.8 m mast.
                SpawnLocal(root, new Vector3(0, h + 2.4f, 0), new Vector3(0.12f, 2.4f, 0.12f), metal, "Mast", PrimitiveType.Cylinder);
                SpawnLocal(root, new Vector3(0, h + 4.9f, 0), new Vector3(0.5f, 0.5f, 0.5f),
                    CityVisualPalette.Beacon(new Color(1f, 0.25f, 0.16f)), "Beacon", PrimitiveType.Sphere);
                return;
            }

            if (cell.type == GridCellType.Building_Mid)
            {
                SetFacade(SpawnLocal(root, new Vector3(0, h * 0.5f, 0), new Vector3(w, h, w), wall, "Mass"), tint, floors);
                SpawnLocal(root, new Vector3(0, h + 0.2f, 0), new Vector3(w * 0.86f, 0.4f, w * 0.86f), stone, "Parapet");
                SpawnLocal(root, new Vector3(w * 0.22f, h + 0.7f, -w * 0.18f), new Vector3(1.6f, 0.9f, 1.4f), metal, "RooftopPlant");
                for (int i = 0; i < 2; i++)
                    SpawnLocal(root, new Vector3(-w * 0.22f + i * 0.8f, h + 0.5f, w * 0.2f),
                        new Vector3(0.45f, 0.3f, 0.45f), metal, "Vent", PrimitiveType.Cylinder);
                return;
            }

            // Small residential: pitched slopes hang off rotated pivots so the
            // non-uniform scale never shears the geometry, plus a ridge cap to
            // close the apex gap between the two slopes.
            SetFacade(SpawnLocal(root, new Vector3(0, h * 0.5f, 0), new Vector3(w, h, w), wall, "Mass"), tint, floors);
            var roofMat = CityVisualPalette.Get(new Color(0.42f, 0.27f, 0.22f), 0.5f, 0f);
            SpawnPitched(root, new Vector3(0, h + 0.45f, w * 0.24f), new Vector3(w * 1.04f, 0.16f, w * 0.64f), roofMat, 24f);
            SpawnPitched(root, new Vector3(0, h + 0.45f, -w * 0.24f), new Vector3(w * 1.04f, 0.16f, w * 0.64f), roofMat, -24f);
            SpawnLocal(root, new Vector3(0, h + 0.95f, 0), new Vector3(w * 1.08f, 0.2f, 0.3f), roofMat, "RidgeCap");
            SpawnLocal(root, new Vector3(w * 0.28f, h + 1.2f, -w * 0.18f), new Vector3(0.6f, 1.6f, 0.6f), stone, "Chimney");
        }

        void BuildDistantSkyline(float span)
        {
            var distantRng = new System.Random(seed + 777);
            var haze = new Color(0.55f, 0.62f, 0.7f);
            var mat = CityVisualPalette.Get(haze, 0.12f, 0f);
            float radius = span * 0.62f;

            for (int i = 0; i < skylineTowers; i++)
            {
                float a = (i / (float)skylineTowers) * Mathf.PI * 2f
                        + ((float)distantRng.NextDouble() - 0.5f) * 0.08f;
                float dist = radius + (float)distantRng.NextDouble() * radius * 0.3f;
                float h = 20f + (float)distantRng.NextDouble() * 80f;
                float bw = 9f + (float)distantRng.NextDouble() * 12f;
                var pos = new Vector3(Mathf.Cos(a) * dist, h * 0.5f, Mathf.Sin(a) * dist);
                SpawnBox(pos, new Vector3(bw, h, bw), haze, "DistantTower", mat);
            }
        }

        void SpawnTree(Vector3 pos, GameObject prefab, bool palm)
        {
            if (prefab != null) { Instantiate(prefab, pos + new Vector3(0, 1f, 0), Quaternion.identity); return; }
            float trunkH = palm ? 4f : 3f;
            var trunk = SpawnBox(pos + new Vector3(0, trunkH * 0.5f, 0), new Vector3(0.45f, trunkH, 0.45f),
                new Color(0.42f, 0.29f, 0.16f), "Trunk");
            var crown = SpawnBox(pos + new Vector3(0, trunkH + 1.1f, 0), new Vector3(palm ? 3f : 2.4f, 2.2f, palm ? 3f : 2.4f),
                palm ? new Color(0.24f, 0.62f, 0.3f) : new Color(0.2f, 0.52f, 0.26f), "Canopy");
            if (palm) crown.transform.rotation = Quaternion.Euler(0, 0, 7f);
        }

        static void SetFacade(GameObject go, Color tint, int floors)
        {
            CityVisualPalette.ApplyFacade(go != null ? go.GetComponent<Renderer>() : null, tint, floors);
        }

        // CreatePrimitive attaches a collider and Destroy is deferred — disable
        // it immediately so detail meshes never register a hit before teardown.
        static void DisableCollider(GameObject go)
        {
            var col = go.GetComponent<Collider>();
            if (col == null) return;
            col.enabled = false;
            Destroy(col);
        }

        GameObject SpawnBox(Vector3 pos, Vector3 scale, Color color, string name, Material mat = null)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.name = name;
            go.transform.position = pos;
            go.transform.localScale = scale;
            go.GetComponent<MeshRenderer>().sharedMaterial = mat ?? CityVisualPalette.Concrete(color);
            DisableCollider(go);
            return go;
        }

        GameObject SpawnLocal(Transform parent, Vector3 pos, Vector3 scale, Material mat, string name, PrimitiveType primitive = PrimitiveType.Cube)
        {
            var go = GameObject.CreatePrimitive(primitive);
            go.name = name;
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            go.transform.localScale = scale;
            go.GetComponent<MeshRenderer>().sharedMaterial = mat;
            DisableCollider(go);
            return go;
        }

        GameObject SpawnMesh(Transform parent, Vector3 pos, Vector3 scale, Material mat, string name, Mesh mesh)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            go.transform.localScale = scale;
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            go.AddComponent<MeshRenderer>().sharedMaterial = mat;
            return go;
        }

        // Rotation on a pivot, non-uniform scale on the child: avoids the shear
        // you get from rotating and scaling the same transform.
        GameObject SpawnPitched(Transform parent, Vector3 pos, Vector3 scale, Material mat, float pitch)
        {
            var pivot = new GameObject("RoofPivot");
            pivot.transform.SetParent(parent, false);
            pivot.transform.localPosition = pos;
            pivot.transform.localRotation = Quaternion.Euler(pitch, 0, 0);
            var slope = GameObject.CreatePrimitive(PrimitiveType.Cube);
            slope.name = "RoofSlope";
            slope.transform.SetParent(pivot.transform, false);
            slope.transform.localScale = scale;
            slope.GetComponent<MeshRenderer>().sharedMaterial = mat;
            DisableCollider(slope);
            return pivot;
        }

        float ZoneHeight(CityZone z) => z switch { CityZone.Financial => 60f, CityZone.Commercial => 22f, _ => 12f };
        Color ZoneColor(CityZone z) => z switch
        {
            CityZone.Financial => new Color(0.56f, 0.64f, 0.68f),
            CityZone.Commercial => new Color(0.38f, 0.68f, 0.78f),
            _ => new Color(0.82f, 0.64f, 0.42f),
        };
        float Perlin(float x, float z)
        {
            float s = Mathf.Sin(x * 12.9898f + z * 78.233f) * 43758.5453f;
            return s - Mathf.Floor(s);
        }
    }
}
