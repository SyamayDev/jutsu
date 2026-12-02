import type { QualitySetting } from '../app/settings';

export type Tier = 'low' | 'medium' | 'high';
export const TIER_ORDER: readonly Tier[] = ['low', 'medium', 'high'];

export interface TierConfig {
  tier: Tier;
  maxPixelRatio: number;
  bloom: 'off' | 'half' | 'full';
  particles: number;
  maxClones: number;
  history: number;
  haze: boolean;
  comboClones: number;
}

export const TIERS: Record<Tier, TierConfig> = {
  low: {
    tier: 'low',
    maxPixelRatio: 1,
    bloom: 'off',
    particles: 0.4,
    maxClones: 4,
    history: 8,
    haze: false,
    comboClones: 1,
  },
  medium: {
    tier: 'medium',
    maxPixelRatio: 1.5,
    bloom: 'half',
    particles: 0.7,
    maxClones: 6,
    history: 16,
    haze: true,
    comboClones: 2,
  },
  high: {
    tier: 'high',
    maxPixelRatio: 2,
    bloom: 'full',
    particles: 1,
    maxClones: 8,
    history: 24,
    haze: true,
    comboClones: 8,
  },
};

export interface DeviceInfo {
  touch: boolean;
  deviceMemory?: number;
  cores?: number;
}

export function detectDevice(): DeviceInfo {
  const nav = globalThis.navigator;
  return {
    touch: (nav?.maxTouchPoints ?? 0) > 0 || globalThis.matchMedia?.('(pointer: coarse)').matches === true,
    deviceMemory: nav?.deviceMemory,
    cores: nav?.hardwareConcurrency,
  };
}

/** Auto mode starts on Medium on desktop and Low on modest touch devices. */
export function initialTier(d: DeviceInfo): Tier {
  if (
    d.touch &&
    ((d.deviceMemory !== undefined && d.deviceMemory <= 4) || (d.cores !== undefined && d.cores <= 4))
  ) {
    return 'low';
  }
  return 'medium';
}

export const AUTO = {
  downFps: 26,
  downSeconds: 3,
  upFps: 55,
  upSeconds: 10,
  minChangeIntervalSec: 10,
} as const;

/**
 * FPS-driven tier controller. Drops one tier after 3 s below 26 FPS, raises one
 * after 10 s above 55 FPS, and never changes more than once per 10 s.
 */
export class AutoQuality {
  private low = 0;
  private high = 0;
  private sinceChange = Infinity;

  constructor(public tier: Tier) {}

  /** @returns the new tier when it changed, otherwise null. */
  update(dtSec: number, fps: number): Tier | null {
    this.sinceChange += dtSec;
    this.low = fps < AUTO.downFps ? this.low + dtSec : 0;
    this.high = fps > AUTO.upFps ? this.high + dtSec : 0;
    if (this.sinceChange < AUTO.minChangeIntervalSec) return null;
    const i = TIER_ORDER.indexOf(this.tier);
    if (this.low >= AUTO.downSeconds && i > 0) return this.change(TIER_ORDER[i - 1]!);
    if (this.high >= AUTO.upSeconds && i < TIER_ORDER.length - 1) return this.change(TIER_ORDER[i + 1]!);
    return null;
  }

  private change(t: Tier): Tier {
    this.tier = t;
    this.low = 0;
    this.high = 0;
    this.sinceChange = 0;
    return t;
  }

  /** Re-arms the controller (e.g. after the tab was hidden). */
  resetCounters(): void {
    this.low = 0;
    this.high = 0;
  }
}

export function resolveTier(setting: QualitySetting, auto: AutoQuality): Tier {
  return setting === 'auto' ? auto.tier : setting;
}
