using UnityEngine;
using Unity.Profiling;
using UnityEngine.Profiling;

namespace CityDestruction.Core
{
    /// <summary>
    /// Lightweight runtime probe for the QA-01..08 gates in
    /// docs/architecture/unity-city-rendering-plan.md. Attach to the scene root;
    /// the sample scene builder does this automatically.
    /// </summary>
    public sealed class CityProfiler : MonoBehaviour
    {
        public static CityProfiler Instance { get; private set; }

        public float LastFrameMs { get; private set; }
        public float AvgFrameMs { get; private set; }
        public float WorstFrameMs { get; private set; }
        // Draw calls / batches are collected with the Profiler and RenderDoc
        // (see the QA plan); Unity 6.6 has no reliable runtime per-frame counter.
        public long AllocatedMemoryBytes { get; private set; }

        readonly ProfilerMarker cityMarker = new ProfilerMarker("City.Render");
        float accumulator;
        int frames;

        void Awake()
        {
            Instance = this;
        }

        void OnDestroy()
        {
            if (Instance == this) Instance = null;
        }

        public ProfilerMarker CityMarker => cityMarker;

        void Update()
        {
            // FrameTimingManager requires Begin/End sampling around the frame;
            // we sample the CPU frame delta as a cheap, always-available proxy.
            LastFrameMs = Time.unscaledDeltaTime * 1000f;
            accumulator += LastFrameMs;
            WorstFrameMs = Mathf.Max(WorstFrameMs, LastFrameMs);
            frames++;
            if (frames >= 120)
            {
                AvgFrameMs = accumulator / frames;
                accumulator = 0f;
                frames = 0;
                SampleMemory();
            }

        }

        public void SampleMemory()
        {
            AllocatedMemoryBytes = Profiler.GetTotalAllocatedMemoryLong();
        }

        public string Report()
        {
            return $"last={LastFrameMs:F1}ms avg={AvgFrameMs:F1}ms worst={WorstFrameMs:F1}ms " +
                   $"alloc={AllocatedMemoryBytes / (1024 * 1024)}MB";
        }
    }
}
