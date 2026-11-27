using UnityEngine;
using CityDestruction.Core;

namespace CityDestruction.Managers
{
    public enum LevelState { Playing, Won, Lost }

    /// <summary>
    /// Countdown timer (default 3:00) + win check.
    /// Win: destruction % >= target before time expires. Lose: timer hits 0 first.
    /// </summary>
    public class LevelManager : MonoBehaviour
    {
        [SerializeField] float timeLimit = 180f;
        [SerializeField] CityDestructionManager cityManager;

        [Header("UI Channels")]
        public FloatEventSO timerEvent;
        public VoidEventSO winEvent;
        public VoidEventSO loseEvent;

        public LevelState State { get; private set; } = LevelState.Playing;
        public float TimeLeft { get; private set; }

        void Awake() => TimeLeft = timeLimit;

        void Update()
        {
            if (State != LevelState.Playing) return;
            TimeLeft = Mathf.Max(0f, TimeLeft - Time.deltaTime);
            timerEvent?.Raise(TimeLeft);

            if (cityManager != null && cityManager.MeetsTarget()) Win();
            else if (TimeLeft <= 0f) Lose();
        }

        public void ResetLevel()
        {
            State = LevelState.Playing;
            TimeLeft = timeLimit;
        }

        void Win() { State = LevelState.Won; winEvent?.Raise(); Debug.Log("[Level] Won"); }
        void Lose() { State = LevelState.Lost; loseEvent?.Raise(); Debug.Log("[Level] Lost"); }
    }
}
