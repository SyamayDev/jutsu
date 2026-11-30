import type { SealKey } from '../gestures/config';
import type { HandPose, TrackedHand } from '../gestures/types';

export interface FixtureExpect {
  /** Seals that must be held at some point (and no other seal). */
  seals?: SealKey[];
  /** Stable poses that must appear at some point. */
  poses?: { left?: HandPose; right?: HandPose };
}

export interface LandmarkFixture {
  format: 'ninjutsu-landmarks';
  version: 1;
  recordedAt: string;
  viewport: { W: number; H: number };
  mirror: boolean;
  label?: string;
  expect?: FixtureExpect;
  frames: { t: number; hands: TrackedHand[] }[];
}

/**
 * Records TrackedHand[] with timestamps for N seconds (debug panel), then
 * downloads them as JSON. Put the file in tests/fixtures/real/ to turn a
 * misdetected gesture into a regression test.
 */
export class LandmarkRecorder {
  private frames: LandmarkFixture['frames'] = [];
  private until = 0;
  private start = 0;
  private meta: Omit<LandmarkFixture, 'frames' | 'recordedAt' | 'format' | 'version'> | null = null;
  private onDone: ((f: LandmarkFixture) => void) | null = null;

  get recording(): boolean {
    return this.meta !== null;
  }

  /** Seconds left (debug display). */
  remaining(now: number): number {
    return this.recording ? Math.max(0, (this.until - now) / 1000) : 0;
  }

  begin(
    now: number,
    seconds: number,
    meta: Omit<LandmarkFixture, 'frames' | 'recordedAt' | 'format' | 'version'>,
    onDone: (f: LandmarkFixture) => void,
  ): void {
    this.frames = [];
    this.start = now;
    this.until = now + seconds * 1000;
    this.meta = meta;
    this.onDone = onDone;
  }

  push(now: number, hands: readonly (TrackedHand | null)[]): void {
    if (!this.meta) return;
    const list = hands.filter((h): h is TrackedHand => h !== null).map(compact);
    this.frames.push({ t: Math.round((now - this.start) * 10) / 10, hands: list });
    if (now >= this.until) this.finish();
  }

  finish(): LandmarkFixture | null {
    if (!this.meta) return null;
    const fixture: LandmarkFixture = {
      format: 'ninjutsu-landmarks',
      version: 1,
      recordedAt: new Date().toISOString(),
      ...this.meta,
      frames: this.frames,
    };
    const done = this.onDone;
    this.meta = null;
    this.onDone = null;
    this.frames = [];
    done?.(fixture);
    return fixture;
  }
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r4 = (v: number) => Math.round(v * 10000) / 10000;

/** A copy with sensible precision (0.1 px on screen, 0.1 mm in world space) to keep fixtures small. */
function compact(h: TrackedHand): TrackedHand {
  return {
    ...h,
    screen: h.screen.map((p) => ({ x: r1(p.x), y: r1(p.y) })),
    world: h.world.map((p) => ({ x: r4(p.x), y: r4(p.y), z: r4(p.z) })),
    fingerBend: h.fingerBend.map(r1) as TrackedHand['fingerBend'],
    palmCenter: { x: r1(h.palmCenter.x), y: r1(h.palmCenter.y) },
    palmNormal: { x: r4(h.palmNormal.x), y: r4(h.palmNormal.y), z: r4(h.palmNormal.z) },
    scale: r1(h.scale),
    velocity: { x: r1(h.velocity.x), y: r1(h.velocity.y) },
    confidence: r4(h.confidence),
    lastSeen: r1(h.lastSeen),
  };
}

/** Triggers a browser download of a JSON file. */
export function downloadJson(name: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
