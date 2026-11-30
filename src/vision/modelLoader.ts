import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { log } from '../app/logger';
import { AppError } from '../ui/errors';

/** The package declares WasmFileset without exporting it. */
export type WasmFileset = Parameters<typeof HandLandmarker.createFromOptions>[0];

export const ASSET = {
  wasmLoader: 'mediapipe/wasm/vision_wasm_internal.js',
  wasmBinary: 'mediapipe/wasm/vision_wasm_internal.wasm',
  hand: 'models/hand_landmarker.task',
  segmenter: 'models/selfie_segmenter.tflite',
  face: 'models/face_landmarker.task',
} as const;

/** URL with a cache-busting version (assets are served with an immutable cache header). */
export function assetUrl(path: string): string {
  const info = __ASSETS__[path];
  const base = import.meta.env.BASE_URL || '/';
  return `${base}${path}${info ? `?v=${encodeURIComponent(info.version)}` : ''}`;
}

export function expectedSize(path: string): number {
  return __ASSETS__[path]?.size ?? 0;
}

/**
 * Downloads a binary while reporting progress. Byte counts are read from the
 * decoded stream, so the expected size from the build-time manifest stays
 * correct even when the server compresses the response.
 */
export async function fetchWithProgress(
  url: string,
  onBytes: (delta: number) => void,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  let res: Response;
  try {
    res = await fetch(url, { signal, credentials: 'same-origin' });
  } catch (err) {
    if ((err as { name?: string }).name === 'AbortError') throw err;
    throw new AppError('model', `Network error while loading ${url}`, err);
  }
  if (!res.ok) throw new AppError('model', `HTTP ${res.status} while loading ${url}`);
  if (!res.body) {
    const buf = new Uint8Array(await res.arrayBuffer());
    onBytes(buf.byteLength);
    return buf;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
    onBytes(value.byteLength);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  if (total === 0) throw new AppError('model', `Empty response for ${url}`);
  return out;
}

/** Aggregates byte progress of several downloads into one 0..1 value. */
export class ProgressTracker {
  private loaded = 0;
  private readonly total: number;

  constructor(
    paths: readonly string[],
    private readonly onProgress: (fraction: number) => void,
  ) {
    this.total = paths.reduce((s, p) => s + Math.max(1, expectedSize(p)), 0);
  }

  add(delta: number): void {
    this.loaded += delta;
    this.onProgress(Math.min(0.999, this.loaded / Math.max(this.total, this.loaded + 1)));
  }
}

export interface VisionAssets {
  fileset: WasmFileset;
  hand: Uint8Array;
  segmenter: Uint8Array | null;
  release(): void;
}

/** Downloads the WASM runtime plus the hand and segmentation models in parallel. */
export async function loadVisionAssets(
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<VisionAssets> {
  const paths = [ASSET.wasmBinary, ASSET.hand, ASSET.segmenter];
  const progress = new ProgressTracker(paths, onProgress);
  const [wasm, hand, segmenter] = await Promise.all([
    fetchWithProgress(assetUrl(ASSET.wasmBinary), (d) => progress.add(d), signal),
    fetchWithProgress(assetUrl(ASSET.hand), (d) => progress.add(d), signal),
    // Segmentation is optional: without it the app still runs the hand jutsu.
    fetchWithProgress(assetUrl(ASSET.segmenter), (d) => progress.add(d), signal).catch((err: unknown) => {
      if ((err as { name?: string }).name === 'AbortError') throw err;
      log.handled('segmenter model unavailable', err);
      return null;
    }),
  ]);
  onProgress(1);
  const blobUrl = URL.createObjectURL(new Blob([wasm as BlobPart], { type: 'application/wasm' }));
  return {
    fileset: {
      wasmLoaderPath: new URL(assetUrl(ASSET.wasmLoader), location.href).href,
      wasmBinaryPath: blobUrl,
    },
    hand,
    segmenter,
    release: () => URL.revokeObjectURL(blobUrl),
  };
}

interface EmscriptenModuleConfig {
  print: (msg: string) => void;
  printErr: (msg: string) => void;
}

/**
 * Creates a MediaPipe task with the WASM runtime's stdout/stderr routed to the
 * app logger. TFLite/glog write purely informational lines ("INFO: Created
 * TensorFlow Lite XNNPACK delegate…") to stderr, which Emscripten would print
 * as console.error. MediaPipe picks the config up from `self.Module` and clears
 * it after instantiation, so it is set right before every creation.
 */
export async function createTask<T>(factory: () => Promise<T>): Promise<T> {
  const g = globalThis as unknown as { Module?: EmscriptenModuleConfig };
  g.Module = {
    print: (msg) => log.debug('[mediapipe]', msg),
    printErr: (msg) => {
      if (/^(E|F)\d{4}|error|abort/i.test(msg) && !/^I\d{4}|^INFO|^W\d{4}|WARNING/.test(msg)) {
        log.warn('[mediapipe]', msg);
      } else {
        log.debug('[mediapipe]', msg);
      }
    },
  };
  try {
    return await factory();
  } finally {
    // MediaPipe clears it on success; make sure a failed attempt doesn't leak into the next one.
    g.Module = undefined;
  }
}
