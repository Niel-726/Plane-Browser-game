import { BlendFunction, Effect } from 'postprocessing'
import { Uniform } from 'three'
import { wrapEffect } from '@react-three/postprocessing'

// Ordered-dither + colour quantisation in one pass. Dithering has to happen
// *before* quantisation, which is why this is a single effect rather than a
// noise effect followed by ColorDepth (the latter would dither already-flat
// bands and just add speckle).
//
// The Bayer matrix is evaluated per pixel-grid cell (not per screen pixel) so
// every block of the pixelated image gets one dither threshold, matching the
// chunky, hand-placed feel of pixel art while keeping the underlying 3D detail.
const fragmentShader = /* glsl */ `
uniform float levels;
uniform float granularity;
uniform float strength;

float bayer2(vec2 a) {
  a = floor(a);
  return fract(a.x / 2.0 + a.y * a.y * 0.75);
}

float bayer4(vec2 a) {
  return bayer2(0.5 * a) * 0.25 + bayer2(a);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 cell = floor(gl_FragCoord.xy / max(granularity, 1.0));
  float threshold = bayer4(cell) - 0.5;
  float stepSize = 1.0 / max(levels, 2.0);
  vec3 c = inputColor.rgb + threshold * stepSize * strength;
  c = floor(c / stepSize + 0.5) * stepSize;
  outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
}
`

class PixelPaletteEffect extends Effect {
  constructor({ levels = 24, granularity = 2, strength = 1 } = {}) {
    super('PixelPaletteEffect', fragmentShader, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ['levels', new Uniform(levels)],
        ['granularity', new Uniform(granularity)],
        ['strength', new Uniform(strength)],
      ]),
    })
  }

  // Accessors let R3F apply prop changes to the live uniforms without
  // reconstructing the effect (wrapEffect passes props straight through).
  get levels() { return this.uniforms.get('levels').value }
  set levels(v) { this.uniforms.get('levels').value = v }
  get granularity() { return this.uniforms.get('granularity').value }
  set granularity(v) { this.uniforms.get('granularity').value = v }
  get strength() { return this.uniforms.get('strength').value }
  set strength(v) { this.uniforms.get('strength').value = v }
}

export const PixelPalette = wrapEffect(PixelPaletteEffect)
