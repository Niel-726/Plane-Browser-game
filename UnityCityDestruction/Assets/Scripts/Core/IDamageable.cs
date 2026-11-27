using UnityEngine;

namespace CityDestruction.Core
{
    /// <summary>Anything that can receive damage (buildings, props, landmarks).</summary>
    public interface IDamageable
    {
        void TakeDamage(float amount, Vector3 hitPoint, string sourceId = null);
        bool IsDestroyed { get; }
        float Health01 { get; }
    }
}
