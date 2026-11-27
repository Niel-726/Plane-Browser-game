import { BlendFunction, Effect } from 'postprocessing'
import { Uniform } from 'three'
import { wrapEffect } from '@react-three/postprocessing'

// Inked pixel outlines. Sampling the source at one pixel-grid cell apart means
// the detected edge is quantised to the same cells as the pixelation pass, so
// dragons, aircraft and buildings all get a chunky contour rather than a
// sub-pixel antialiased one. Runs before PixelPalette so the ink is dithered and
// colour-quantised together with the rest of the frame.
const fragmentShader = /* glsl */ `
uniform float granularity;
uniform float strength;
uniform float threshold;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 o = max(granularity, 1.0) / max(resolution, vec2(1.0));
  float l = luma(texture2D(inputBuffer, uv - vec2(o.x, 0.0)).rgb);
  float r = luma(texture2D(inputBuffer, uv + vec2(o.x, 0.0)).rgb);
  float u = luma(texture2D(inputBuffer, uv - vec2(0.0, o.y)).rgb);
  float d = luma(texture2D(inputBuffer, uv + vec2(0.0, o.y)).rgb);
  float edge = length(vec2(r - l, d - u));
  float ink = smoothstep(threshold, threshold + 0.16, edge) * strength;
  outputColor = vec4(mix(inputColor.rgb, inputColor.rgb * 0.16, ink), inputColor.a);
}
`

class PixelOutlineEffect extends Effect {
  constructor({ granularity = 2, strength = 0.75, threshold = 0.14 } = {}) {
    super('PixelOutlineEffect', fragmentShader, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ['granularity', new Uniform(granularity)],
        ['strength', new Uniform(strength)],
        ['threshold', new Uniform(threshold)],
      ]),
    })
  }

  get granularity() { return this.uniforms.get('granularity').value }
  set granularity(v) { this.uniforms.get('granularity').value = v }
  get strength() { return this.uniforms.get('strength').value }
  set strength(v) { this.uniforms.get('strength').value = v }
  get threshold() { return this.uniforms.get('threshold').value }
  set threshold(v) { this.uniforms.get('threshold').value = v }
}

export const PixelOutline = wrapEffect(PixelOutlineEffect)
