import type { Vec2, Vec3 } from '../gestures/types';

/**
 * The single source of truth for mapping the camera image onto the viewport
 * ("object-fit: cover" + optional mirror). The composite shader receives the
 * same numbers as uniforms, so video, mask, landmarks and face all line up.
 *
 *   k  = max(W / vw, H / vh)
 *   dw = vw * k,  dh = vh * k
 *   ox = (W - dw) / 2,  oy = (H - dh) / 2
 *   screenX = ox + (mirror ? 1 - nx : nx) * dw
 *   screenY = oy + ny * dh
 */
export interface CoverMap {
  /** Viewport size (CSS px). */
  W: number;
  H: number;
  /** Video size (px). */
  vw: number;
  vh: number;
  k: number;
  dw: number;
  dh: number;
  ox: number;
  oy: number;
  mirror: boolean;
}

export function coverMap(W: number, H: number, vw: number, vh: number, mirror: boolean): CoverMap {
  const safeVw = vw > 0 ? vw : 1;
  const safeVh = vh > 0 ? vh : 1;
  const k = Math.max(W / safeVw, H / safeVh);
  const dw = safeVw * k;
  const dh = safeVh * k;
  return { W, H, vw: safeVw, vh: safeVh, k, dw, dh, ox: (W - dw) / 2, oy: (H - dh) / 2, mirror };
}

/** Normalized raw-video coordinates → viewport px. */
export function toScreen(m: CoverMap, nx: number, ny: number, out: Vec2 = { x: 0, y: 0 }): Vec2 {
  out.x = m.ox + (m.mirror ? 1 - nx : nx) * m.dw;
  out.y = m.oy + ny * m.dh;
  return out;
}

/** Viewport px → normalized raw-video coordinates (inverse of toScreen). */
export function toVideo(m: CoverMap, sx: number, sy: number, out: Vec2 = { x: 0, y: 0 }): Vec2 {
  const u = (sx - m.ox) / m.dw;
  out.x = m.mirror ? 1 - u : u;
  out.y = (sy - m.oy) / m.dh;
  return out;
}

/** Length in px of a normalized-video distance measured along x. */
export function videoToScreenLength(m: CoverMap, n: number): number {
  return n * m.dw;
}

/**
 * Viewport px → three.js world position on the z = 0 plane of the effects
 * scene (camera centred, 1 world unit = 1 CSS px at z = 0, y up).
 */
export function screenToWorld(
  W: number,
  H: number,
  sx: number,
  sy: number,
  out: Vec3 = { x: 0, y: 0, z: 0 },
): Vec3 {
  out.x = sx - W / 2;
  out.y = H / 2 - sy;
  out.z = 0;
  return out;
}

/** Distance of the effects camera so that the z = 0 plane exactly fills the viewport. */
export function cameraDistance(H: number, fovDeg: number): number {
  return H / 2 / Math.tan((fovDeg * Math.PI) / 360);
}
