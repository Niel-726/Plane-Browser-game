using System.Collections.Generic;
using UnityEngine;

namespace CityDestruction.Core
{
    /// <summary>
    /// Static 16m-cell visibility map for the procedural city (plan P1).
    /// Near cells render every part; mid cells drop roof gear; far cells keep
    /// only the body silhouette. Cheap enough to run every fourth frame.
    /// </summary>
    public sealed class CityVisibility : MonoBehaviour
    {
        public static CityVisibility Instance { get; private set; }

        // Keep roof silhouettes (masts, antennas, finials) in view at the
        // shipped 220m camera; only tiny clutter should be culled early.
        public float fullDetailRange = 300f;
        public float silhouetteRange = 500f;
        public float cellSize = 16f;

        sealed class Entry
        {
            public Renderer renderer;
            public bool originalEnabled;
        }

        readonly Dictionary<Vector2Int, List<Entry>> cells = new Dictionary<Vector2Int, List<Entry>>();
        readonly List<Vector2Int> activeCells = new List<Vector2Int>();
        int tick;

        static readonly string[] DetailNames = { "vent", "post", "plant", "garden", "mast", "antenna", "tank", "finial" };

        void Awake() => Instance = this;
        void OnDestroy() { if (Instance == this) Instance = null; }

        public static void Register(GameObject building)
        {
            if (Instance == null || building == null) return;
            var key = new Vector2Int(
                Mathf.FloorToInt(building.transform.position.x / Instance.cellSize),
                Mathf.FloorToInt(building.transform.position.z / Instance.cellSize));
            Instance.cells.TryGetValue(key, out var list);
            if (list == null) { list = new List<Entry>(); Instance.cells[key] = list; }
            // Damage mesh swaps destroy old renderers; prune them before adding.
            list.RemoveAll((e) => e.renderer == null);
            foreach (var r in building.GetComponentsInChildren<Renderer>(true))
            {
                bool exists = false;
                for (int i = 0; i < list.Count; i++)
                    if (list[i].renderer == r) { exists = true; break; }
                if (!exists) list.Add(new Entry { renderer = r, originalEnabled = r.enabled });
            }
        }

        void Update()
        {
            if (++tick % 4 != 0 || Camera.main == null) return;
            var cam = Camera.main.transform.position;
            activeCells.Clear();
            foreach (var pair in cells) activeCells.Add(pair.Key);

            foreach (var key in activeCells)
            {
                var list = cells[key];
                list.RemoveAll((e) => e.renderer == null);
                float dist = Vector2.Distance(
                    new Vector2(cam.x, cam.z),
                    new Vector2((key.x + 0.5f) * cellSize, (key.y + 0.5f) * cellSize));
                bool near = dist <= fullDetailRange;
                foreach (var e in list)
                {
                    bool isDetail = IsDetail(e.renderer.name);
                    // Only roof gear is ever hidden here. Building bodies must
                    // stay visible at every distance — LODGroup handles their
                    // distant silhouette, so disabling them made the city vanish.
                    bool detailOk = !isDetail || (near && cam.y <= 260f);
                    e.renderer.enabled = e.originalEnabled && detailOk;
                }
            }
        }

        static bool IsDetail(string name)
        {
            for (int i = 0; i < DetailNames.Length; i++)
                if (name.IndexOf(DetailNames[i], System.StringComparison.OrdinalIgnoreCase) >= 0) return true;
            return false;
        }
    }
}
