/**
 * Sharingan iris on a camera-facing quad (half-size = 1.25 iris radii): a red
 * iris with a dark limbal ring and pupil, three tomoe circling on a thin ring
 * (uMangekyo = 0) or three black pinwheel blades (uMangekyo = 1), plus a red
 * glow just outside the iris. Premultiplied alpha: the iris covers the real
 * eye, the glow adds light around it.
 */
export const EYE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform float uMangekyo;
varying vec2 vUv;
const float PI = 3.14159265;

float tomoe(vec2 p, float ang) {
  vec2 c = vec2(cos(ang), sin(ang)) * 0.55;
  float head = 1.0 - smoothstep(0.11, 0.15, length(p - c));
  // The tail trails behind the head along the orbit, drifting outward and tapering.
  float rel = mod(ang - atan(p.y, p.x) + 2.0 * PI, 2.0 * PI);
  float tail = 0.0;
  if (rel < 1.25) {
    float k = rel / 1.25;
    float w = 0.12 * (1.0 - k) + 0.01;
    tail = 1.0 - smoothstep(w * 0.7, w, abs(length(p) - (0.55 + 0.11 * k)));
  }
  return max(head, tail);
}

void main() {
  vec2 p = (vUv - 0.5) * 2.5;
  float r = length(p);
  float th = atan(p.y, p.x);
  float iris = 1.0 - smoothstep(0.95, 1.02, r);
  vec3 red = mix(vec3(1.0, 0.07, 0.09), vec3(0.5, 0.0, 0.03), smoothstep(0.15, 1.0, r));
  float limbal = smoothstep(0.84, 0.95, r);
  float pupil = 1.0 - smoothstep(0.15, 0.2, r);
  float spin = uTime * 0.9;
  float marks = 0.0;
  if (uMangekyo < 0.5) {
    float orbit = 1.0 - smoothstep(0.012, 0.035, abs(r - 0.55));
    marks = max(orbit * 0.85, max(tomoe(p, spin), max(tomoe(p, spin + 2.0944), tomoe(p, spin + 4.1888))));
  } else {
    // Three curved blades from the pupil out to the rim.
    float sector = fract((th + spin * 0.4) / (2.0 * PI / 3.0) + r * 0.75);
    float blade = smoothstep(0.0, 0.06, sector) * (1.0 - smoothstep(0.3, 0.38, sector));
    marks = blade * smoothstep(0.12, 0.3, r) * (1.0 - smoothstep(0.9, 0.97, r));
    marks = max(marks, (1.0 - smoothstep(0.24, 0.3, r)) * 0.9);
  }
  vec3 col = mix(red, vec3(0.04, 0.0, 0.0), clamp(max(limbal * 0.9, max(pupil, marks)), 0.0, 1.0));
  // A little HDR on the red so it blooms; a glint at the top left.
  col += vec3(0.6, 0.02, 0.02) * (1.0 - smoothstep(0.0, 0.8, r)) * (1.0 - max(marks, pupil));
  col += vec3(1.0) * (1.0 - smoothstep(0.05, 0.11, length(p - vec2(-0.32, 0.36)))) * 0.8;
  float glow = exp(-pow((r - 1.0) * 3.2, 2.0)) * (1.0 - iris);
  float a = iris * uAlpha;
  gl_FragColor = vec4(col * a + vec3(1.0, 0.08, 0.06) * glow * 0.9 * uAlpha, a);
}
`;

/**
 * Kamui: spiral arms winding into the centre on a camera-facing quad (r = 1 at
 * the quad edge), additive. The video swirl itself happens in the composite.
 */
export const VORTEX_FRAG = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  if (r > 1.0) discard;
  float th = atan(p.y, p.x);
  float arms = sin(th * 3.0 + log(r + 0.02) * 5.0 + uTime * 7.0);
  float line = smoothstep(0.55, 1.0, arms);
  float fade = smoothstep(1.0, 0.55, r) * smoothstep(0.04, 0.22, r);
  vec3 col = mix(vec3(0.35, 0.22, 0.9), vec3(0.85, 0.75, 1.3), line);
  float rim = exp(-pow((r - 0.22) * 10.0, 2.0));
  gl_FragColor = vec4((col * line * fade * 0.55 + vec3(0.7, 0.55, 1.4) * rim * 0.5) * uAlpha, 1.0);
}
`;
