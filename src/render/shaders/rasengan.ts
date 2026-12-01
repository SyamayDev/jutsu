import { NOISE } from './common';

export const BILLBOARD_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * Rasengan core on a camera-facing quad: a sphere of radius 0.42 (quad units)
 * with a blue-white fresnel rim, two fbm layers swirling in opposite
 * directions, a hot white centre and a soft outer glow. HDR (> 1) so only the
 * effect blooms.
 */
export const RASENGAN_FRAG = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
uniform float uForm;      // 0..1 formation
uniform vec3 uColor;
uniform float uWild;      // Ōdama: rougher, larger swirl
uniform float uBright;
varying vec2 vUv;
${NOISE}
vec2 rot(vec2 p, float a) { float c = cos(a); float s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float d = length(p) / 0.42;
  float sphere = 1.0 - smoothstep(0.96, 1.04, d);
  float z = sqrt(max(0.0, 1.0 - min(d, 1.0) * min(d, 1.0)));
  float fres = pow(1.0 - z, 2.2) * sphere;
  // Differential rotation: inner layers spin faster → a spiral.
  float spin = uTime * (9.0 + uWild * 4.0);
  vec2 q1 = rot(p, spin * (1.2 - d * 0.6));
  vec2 q2 = rot(p, -spin * (1.4 - d * 0.5));
  float n1 = fbm(q1 * (4.0 + uWild * 1.5) + vec2(uTime * 0.7, 0.0));
  float n2 = fbm(q2 * (5.5 + uWild * 2.0) - vec2(0.0, uTime * 0.9));
  float swirl = smoothstep(0.42, 0.95, n1 * 0.62 + n2 * 0.58) * sphere;
  float streak = pow(max(0.0, sin(atan(q1.y, q1.x) * 3.0 + d * 9.0 - uTime * 20.0)), 6.0) * sphere * 0.5;
  // A small white-hot centre; the swirl and rim stay mostly below the bloom threshold so the
  // sphere keeps its shape instead of blooming into a white blob.
  float core = exp(-d * d * 18.0);
  vec3 col = uColor * (swirl * 0.85 + fres * 1.25 + streak * 0.8) + vec3(1.0) * core * 1.2 * uForm;
  float glow = exp(-max(d - 0.95, 0.0) * 4.5) * (1.0 - sphere);
  col += uColor * glow * 0.3;
  float a = clamp(uIntensity, 0.0, 1.0);
  gl_FragColor = vec4(col * a * uBright, 1.0);
}
`;

/**
 * Body of the energy ball (normal blending, drawn before the additive core):
 * dims whatever is behind the sphere so the ball reads the same over bright
 * skin and dark clothes alike.
 */
export const OCCLUDER_FRAG = /* glsl */ `
uniform float uOpacity;
uniform vec3 uTint;
varying vec2 vUv;
void main() {
  float d = length((vUv - 0.5) * 2.0) / 0.42;
  float a = (1.0 - smoothstep(0.82, 1.02, d)) * uOpacity;
  gl_FragColor = vec4(uTint, a);
}
`;

/**
 * Rasenshuriken blades on a disc (uv radius 1 = blade tips): four crescent
 * blades curving back from a thin ring around the core, white with light-blue
 * edges, semi-transparent, with a 4-copy angular motion blur.
 */
export const BLADES_FRAG = /* glsl */ `
uniform float uRot;
uniform float uGrow;
uniform float uIntensity;
uniform float uCoreR;
uniform float uTime;
varying vec2 vUv;
${NOISE}
float blade(float r, float th, float rot, float r0, float r1) {
  if (r < r0 * 0.92 || r > r1) return 0.0;
  float u = clamp((r - r0) / max(r1 - r0, 1e-3), 0.0, 1.0);
  float phi = th - rot - 1.75 * (r - r0);
  phi = mod(phi + 0.785398, 1.570796) - 0.785398;
  float hw = 0.34 * pow(1.0 - u, 0.8) + 0.015;
  float body = 1.0 - smoothstep(hw - 0.05, hw, abs(phi));
  float edge = smoothstep(hw * 0.55, hw, abs(phi)) * body;
  // Bodies fade out toward the core so the palm is not washed out; rims stay.
  return body * smoothstep(0.0, 0.35, u) + edge;
}
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  float th = atan(p.y, p.x);
  float r0 = uCoreR * 1.12;
  float r1 = r0 + (1.0 - r0) * uGrow;
  float acc = 0.0;
  float edgeAcc = 0.0;
  // Motion blur: 4 copies trailing behind the rotation.
  for (int i = 0; i < 4; i++) {
    float w = i == 0 ? 1.0 : i == 1 ? 0.42 : i == 2 ? 0.22 : 0.1;
    float b = blade(r, th, uRot - float(i) * 0.09, r0, r1);
    acc = max(acc, min(b, 1.0) * w);
    edgeAcc = max(edgeAcc, max(b - 1.0, 0.0) * w);
  }
  float ring = exp(-pow((r - r0) / 0.012, 2.0)) * 1.3;
  float wind = fbm(vec2(th * 2.0 + uTime * 6.0, r * 6.0)) * smoothstep(r1, r0, r) * 0.08 * uGrow;
  vec3 white = vec3(0.9, 0.97, 1.05);
  vec3 blue = vec3(0.45, 0.85, 1.7);
  vec3 col = white * acc * 0.36 + blue * edgeAcc * 1.3 + vec3(1.2, 1.4, 1.7) * ring + blue * wind;
  float fadeOut = 1.0 - smoothstep(0.97, 1.0, r);
  gl_FragColor = vec4(col * uIntensity * fadeOut, 1.0);
}
`;

/** Thin expanding ring (formation complete / shockwave). */
export const RING_FRAG = /* glsl */ `
uniform float uProgress;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float r = length(vUv - 0.5) * 2.0;
  float w = 0.035 + 0.05 * (1.0 - uProgress);
  float ring = exp(-pow((r - 0.92) / w, 2.0));
  float fade = 1.0 - uProgress;
  gl_FragColor = vec4(uColor * ring * fade * 2.0, 1.0);
}
`;
