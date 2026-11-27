using System;
using UnityEngine;

namespace CityDestruction.Core
{
    /// <summary>
    /// Generic ScriptableObject event channel.
    /// Create assets via: Right-click > Create > CityDestruction > Float/Int/String/Void Event.
    /// Producers Raise(), HUD subscribes — no Update() polling anywhere.
    /// </summary>
    public abstract class GameEventSO<T> : ScriptableObject
    {
        public event Action<T> OnEvent;
        public void Raise(T value) => OnEvent?.Invoke(value);
    }

    [CreateAssetMenu(menuName = "CityDestruction/Float Event")]
    public class FloatEventSO : GameEventSO<float> { }

    [CreateAssetMenu(menuName = "CityDestruction/Int Event")]
    public class IntEventSO : GameEventSO<int> { }

    [CreateAssetMenu(menuName = "CityDestruction/String Event")]
    public class StringEventSO : GameEventSO<string> { }

    [CreateAssetMenu(menuName = "CityDestruction/Void Event")]
    public class VoidEventSO : ScriptableObject
    {
        public event Action OnEvent;
        public void Raise() => OnEvent?.Invoke();
    }
}
