// Hangar showroom view modes. Pure constants/helpers so the front-facing
// start angle and the mode contract are unit-testable without a WebGL canvas.

// Camera sits at (+X, +Y, +Z) looking at the plane; the nose points -Z at yaw 0.
// A half-turn plus the old hero angle puts the nose toward the camera in a
// 3/4 front view instead of showing the tail first.
export const FRONT_YAW = Math.PI + 0.55
export const PREVIEW_CAMERA_XZ = Object.freeze({ x: 0.72, z: 0.63 })

export const AUTO_ROTATE = 'auto'
export const FIXED_VIEW = 'fixed'
export const AUTO_ROTATE_DELAY = 1.6 // seconds a new plane holds its front view

export function isAutoRotate(mode) {
  return mode !== FIXED_VIEW
}

// 1 = nose directly at the camera, -1 = tail toward the camera.
export function noseFacingScore(yaw) {
  const nx = -Math.sin(yaw)
  const nz = -Math.cos(yaw)
  const len = Math.hypot(PREVIEW_CAMERA_XZ.x, PREVIEW_CAMERA_XZ.z)
  return (nx * PREVIEW_CAMERA_XZ.x + nz * PREVIEW_CAMERA_XZ.z) / len
}
