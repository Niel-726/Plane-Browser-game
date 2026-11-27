using UnityEngine;
using CityDestruction.Core;

namespace CityDestruction.UI
{
    /// <summary>
    /// Event-driven prototype HUD. Subscribes to ScriptableObject channels in
    /// OnEnable and unsubscribes in OnDisable. Uses IMGUI so it has no dependency
    /// on the UI or TextMeshPro packages — it compiles in any Unity project.
    /// </summary>
    public class HUDController : MonoBehaviour
    {
        [Header("Channels (same assets as Managers)")]
        [SerializeField] FloatEventSO destructionEvent;
        [SerializeField] FloatEventSO moneyEvent;
        [SerializeField] FloatEventSO timerChannel;
        [SerializeField] StringEventSO objectiveChannel;
        [SerializeField] float targetPercent = 0.65f;

        float destroyed;
        float damageMoney;
        float timeLeft;
        string objective = "";

        void OnEnable()
        {
            if (destructionEvent) destructionEvent.OnEvent += OnPercent;
            if (moneyEvent) moneyEvent.OnEvent += OnMoney;
            if (timerChannel) timerChannel.OnEvent += OnTimer;
            if (objectiveChannel) objectiveChannel.OnEvent += OnObjective;
        }

        void OnDisable()
        {
            if (destructionEvent) destructionEvent.OnEvent -= OnPercent;
            if (moneyEvent) moneyEvent.OnEvent -= OnMoney;
            if (timerChannel) timerChannel.OnEvent -= OnTimer;
            if (objectiveChannel) objectiveChannel.OnEvent -= OnObjective;
        }

        void OnPercent(float v) => destroyed = v;
        void OnMoney(float v) => damageMoney = v;

        void OnTimer(float t)
        {
            timeLeft = t;
        }

        void OnObjective(string raw)
        {
            var parts = (raw ?? "").Split('|');
            objective = parts.Length == 2 ? parts[1] : raw;
        }

        void OnGUI()
        {
            int m = Mathf.FloorToInt(timeLeft / 60f);
            int s = Mathf.FloorToInt(timeLeft % 60f);
            var box = new Rect(12f, 12f, 320f, 104f);
            GUI.Box(box,
                $"DAMAGE ${damageMoney:0}\n" +
                $"DESTROYED {destroyed:P0} / {targetPercent:P0}\n" +
                $"TIME {m}:{s:00}\n" +
                (string.IsNullOrEmpty(objective) ? "" : objective));
        }
    }
}
