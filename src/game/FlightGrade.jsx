import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { HueSaturation, wrapEffect } from '@react-three/postprocessing'
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import * as THREE from 'three'
import { gameRef } from './gameRef.js'
import { useGameStore } from '../store.js'

// Radial blur adapted from the plane-art reference (R3F-takes-flight MotionBlur).
// Its strength is driven by boost state, not by React renders, so the composer
// stays stable while throttle/boost telemetry changes every frame.
const fragmentShader = /* glsl */`
uniform float strength;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 radial = (uv - vec2(0.5)) * vec2(aspect, 1.0);
  float dist = length(radial);
  vec2 offset = radial * strength * smoothstep(0.08, 0.5, dist);
  vec4 accum = inputColor * 0.34;
  accum += texture2D(inputBuffer, uv - offset * 0.5) * 0.26;
  accum += texture2D(inputBuffer, uv - offset) * 0.20;
  accum += texture2D(inputBuffer, uv - offset * 1.6) * 0.12;
  accum += texture2D(inputBuffer, uv + offset * 0.35) * 0.08;
  outputColor = accum;
}
`

class RadialBlurEffectImpl extends Effect {
  constructor() {
    super('DragonDefenseRadialBlur', fragmentShader, {
      attributes: EffectAttribute.CONVOLUTION,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([['strength', new THREE.Uniform(0)]]),
    })
  }

  update(renderer, inputBuffer, deltaTime) {
    const store = useGameStore.getState()
    const active = store.phase === 'playing' && gameRef.boosting && !store.reduceMotion
    const uniform = this.uniforms.get('strength')
    uniform.value = THREE.MathUtils.damp(uniform.value, active ? 0.06 : 0, 6, deltaTime)
  }
}

export const RadialBlur = wrapEffect(RadialBlurEffectImpl)

// Warm grade: idle is neutral so snow and city silhouettes keep their real
// colour; boosting nudges hue/saturation the way the reference video does.
export function WarmGrade() {
  const ref = useRef(null)
  useFrame((_, delta) => {
    const effect = ref.current
    if (!effect) return
    const store = useGameStore.getState()
    const active = store.phase === 'playing' && gameRef.boosting && !store.reduceMotion
    effect.hue = THREE.MathUtils.damp(effect.hue, active ? -0.06 : 0, 5, delta)
    effect.saturation = THREE.MathUtils.damp(effect.saturation, active ? 0.12 : 0, 5, delta)
  })
  return <HueSaturation ref={ref} blendFunction={BlendFunction.NORMAL} hue={0} saturation={0} />
}
