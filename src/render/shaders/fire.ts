import { NOISE } from './common';

/**
 * Great Fireball: turbulent fbm fire with a white → yellow → orange → red →
 * dark-smoke ramp from the core outward. Premultiplied alpha so the smoky rim
 * can darken the video while the core adds HDR light.
 */
export const FIRE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  vec2 flow = vec2(0.0, -uTime * 2.2);
  float n = fbm(p * 2.6 + flow + vec2(uTime * 0.4, 0.0));
  float n2 = fbm(p * 5.5 - vec2(uTime * 1.1, uTime * 3.0));
  float e = r + (n - 0.5) * 0.42 + (n2 - 0.5) * 0.18;
  float heat = 1.0 - smoothstep(0.0, 0.78, e);
  float body = 1.0 - smoothstep(0.62, 0.98, e);
  vec3 smoke = vec3(0.08, 0.05, 0.04);
  vec3 c = mix(smoke, vec3(0.95, 0.18, 0.03), smoothstep(0.02, 0.3, heat));
  c = mix(c, vec3(1.0, 0.48, 0.06), smoothstep(0.25, 0.55, heat));
  c = mix(c, vec3(1.0, 0.85, 0.3), smoothstep(0.5, 0.78, heat));
  c = mix(c, vec3(1.0, 0.98, 0.85), smoothstep(0.78, 1.0, heat));
  // Core is HDR so it blooms; the rim stays dark smoke.
  c *= 1.0 + smoothstep(0.5, 1.0, heat) * 0.7;
  float a = body * uIntensity;
  // Smoke only partially covers; fire is opaque.
  a *= mix(0.55, 1.0, smoothstep(0.05, 0.35, heat));
  gl_FragColor = vec4(c * a, a);
}
`;
