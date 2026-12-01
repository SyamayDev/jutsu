/** Runtime flags read once from the URL (`?debug=1&sim=1`). */
export interface AppEnv {
  /** Debug panel, skeleton labels, logs. Also toggled by tapping the logo 5 times. */
  debug: boolean;
  /** Fully synthetic input (hands, person mask, face and video); no camera or models needed. */
  sim: boolean;
  /** Simulates a face model that fails to load (tests the Katon fallback). */
  noFace: boolean;
  /** Simulates a device without segmentation support. */
  noSeg: boolean;
  /** Tints the person mask (debug). */
  maskDebug: boolean;
}

function readFlags(): AppEnv {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(globalThis.location?.search ?? '');
  } catch {
    params = new URLSearchParams();
  }
  const on = (k: string) => params.get(k) === '1' || params.get(k) === 'true';
  const sim = on('sim');
  return {
    // Sim mode shows the debug panel unless `debug=0` (clean screenshots, settings tests).
    debug: on('debug') || (sim && params.get('debug') !== '0'),
    sim,
    noFace: on('noface'),
    noSeg: on('noseg'),
    maskDebug: on('mask'),
  };
}

export const env: AppEnv = readFlags();

export function setDebug(enabled: boolean): void {
  env.debug = enabled;
}
