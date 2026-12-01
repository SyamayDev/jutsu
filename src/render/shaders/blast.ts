import { NOISE } from './common';

/**
 * Wind dome of the Rasenshuriken blast: a bright expanding shell, a swirling
 * translucent interior and fine radial needles (HDR, additive).
 */
export const BLAST_FRAG = /* glsl */ `
uniform float uR;       // shell radius (quad units, 0..~1.2)
uniform float uFade;    // 1 → 0
uniform float uTime;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float n = fbm(vec2(a * 2.5 + uTime * 1.8, r * 4.0 - uTime * 3.5));
  float shell = exp(-pow((r - uR) / (0.035 + 0.05 * uR), 2.0));
  float inside = 1.0 - smoothstep(uR * 0.92, uR, r);
  float fill = inside * (0.06 + 0.2 * n);
  float needles = pow(max(0.0, sin(a * 90.0 + n * 9.0)), 24.0) * inside * (0.4 + 0.6 * r / max(uR, 0.01));
  vec3 col = vec3(0.7, 0.9, 1.35) * (shell * 1.7 + fill + needles * 1.2);
  gl_FragColor = vec4(col * uFade, 1.0);
}
`;
