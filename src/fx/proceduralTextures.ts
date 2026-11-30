import * as THREE from 'three';

/** Small deterministic value noise for canvas-generated textures. */
function makeNoise(seed: number): (x: number, y: number) => number {
  const perm = new Uint8Array(512);
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [p[i], p[j]] = [p[j]!, p[i]!];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]!;
  const grad = (h: number) => (h & 255) / 255;
  return (x: number, y: number) => {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = grad(perm[perm[xi]! + yi]!);
    const b = grad(perm[perm[xi + 1]! + yi]!);
    const c = grad(perm[perm[xi]! + yi + 1]!);
    const d = grad(perm[perm[xi + 1]! + yi + 1]!);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

function fbm(n: (x: number, y: number) => number, x: number, y: number, oct = 5): number {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * n(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

function canvasTexture(size: number, draw: (img: ImageData) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  draw(img);
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Soft round puff of smoke (white, alpha from fbm). Normal blending. */
export function smokeTexture(seed = 3): THREE.CanvasTexture {
  const n = makeNoise(seed);
  return canvasTexture(128, (img) => {
    const S = img.width;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = (x / S) * 2 - 1;
        const v = (y / S) * 2 - 1;
        const r = Math.hypot(u, v);
        const f = fbm(n, x / 22, y / 22);
        const edge = Math.max(0, 1 - r * (1.1 + (0.5 - f) * 0.9));
        const a = Math.pow(Math.min(1, edge * 1.6), 1.4) * (0.55 + f * 0.6);
        const shade = 200 + f * 55;
        const i = (y * S + x) * 4;
        img.data[i] = shade;
        img.data[i + 1] = shade;
        img.data[i + 2] = shade + 6;
        img.data[i + 3] = Math.max(0, Math.min(255, a * 255));
      }
    }
  });
}

/** Tree bark: vertical fibres, knots and grooves. */
export function barkTexture(seed = 11): THREE.CanvasTexture {
  const n = makeNoise(seed);
  const tex = canvasTexture(256, (img) => {
    const S = img.width;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const fibres = fbm(n, x / 6, y / 60, 4);
        const groove = Math.pow(Math.abs(Math.sin((x / S) * Math.PI * 14 + fibres * 3.5)), 0.35);
        const knot = Math.max(
          0,
          1 - Math.hypot(((x + 40) % 128) / 128 - 0.5, ((y * 0.6) % 128) / 128 - 0.5) * 5,
        );
        const t = fibres * 0.6 + groove * 0.4 - knot * 0.35;
        const i = (y * S + x) * 4;
        img.data[i] = 70 + t * 70;
        img.data[i + 1] = 46 + t * 46;
        img.data[i + 2] = 28 + t * 26;
        img.data[i + 3] = 255;
      }
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Cut log end: growth rings around the pith, lighter wood with a bark rim. */
export function ringsTexture(seed = 5): THREE.CanvasTexture {
  const n = makeNoise(seed);
  return canvasTexture(256, (img) => {
    const S = img.width;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = (x / S) * 2 - 1;
        const v = (y / S) * 2 - 1;
        const r = Math.hypot(u, v);
        const wob = fbm(n, x / 30, y / 30, 3) * 0.12;
        const rings = 0.5 + 0.5 * Math.sin((r + wob) * 70);
        const bark = r > 0.86 ? 1 : 0;
        const i = (y * S + x) * 4;
        const base = 1 - bark;
        img.data[i] = (175 + rings * 35) * base + 62 * bark;
        img.data[i + 1] = (125 + rings * 28) * base + 40 * bark;
        img.data[i + 2] = (78 + rings * 18) * base + 24 * bark;
        img.data[i + 3] = 255;
      }
    }
  });
}
