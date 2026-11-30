import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SealKey } from '../../src/gestures/config';
import { GestureEngine } from '../../src/gestures/GestureEngine';
import type { HandObservation, HandPose } from '../../src/gestures/types';
import type { LandmarkFixture } from '../../src/input/LandmarkRecorder';
import { ctx } from './helpers';

/**
 * Every landmark recording in tests/fixtures/{synthetic,real} is replayed
 * through the gesture engine. Recordings made from the debug panel can carry
 * an `expect` block (seals that must be held, poses that must appear); any
 * other held seal fails the test. Drop new files in tests/fixtures/real/ and
 * they are picked up automatically.
 */
const DIRS = ['tests/fixtures/synthetic', 'tests/fixtures/real'];

function load(): { file: string; data: LandmarkFixture }[] {
  const out: { file: string; data: LandmarkFixture }[] = [];
  for (const dir of DIRS) {
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json')) continue;
      const file = join(dir, name);
      out.push({ file, data: JSON.parse(readFileSync(file, 'utf8')) as LandmarkFixture });
    }
  }
  return out;
}

function replay(data: LandmarkFixture) {
  const engine = new GestureEngine();
  const c = ctx({ viewport: data.viewport });
  const held = new Set<SealKey>();
  const poses = { left: new Set<HandPose>(), right: new Set<HandPose>() };
  const start = 10_000;
  for (const frame of data.frames) {
    const t = start + frame.t;
    const obs: HandObservation[] = frame.hands.map((h) => ({
      side: h.side,
      screen: h.screen,
      world: h.world,
      confidence: h.confidence,
      t,
      mirrored: data.mirror,
    }));
    engine.ingest(obs, t, c.timing);
    const f = engine.tick(t, c);
    for (const k of Object.keys(f.seals) as SealKey[]) if (f.seals[k].phase === 'held') held.add(k);
    if (f.left) poses.left.add(f.left.pose);
    if (f.right) poses.right.add(f.right.pose);
  }
  return { held, poses };
}

const fixtures = load();

describe('landmark fixtures', () => {
  it('fixture files are well-formed', () => {
    for (const { file, data } of fixtures) {
      expect(data.format, file).toBe('ninjutsu-landmarks');
      expect(data.version, file).toBe(1);
      expect(Array.isArray(data.frames), file).toBe(true);
      for (const f of data.frames) {
        for (const h of f.hands) {
          expect(h.screen.length, file).toBe(21);
          expect(h.world.length, file).toBe(21);
        }
      }
    }
  });

  for (const { file, data } of fixtures) {
    it(`replays ${file.replace(/\\/g, '/')}`, () => {
      const { held, poses } = replay(data);
      const want = data.expect;
      if (!want) return;
      if (want.seals) {
        for (const s of want.seals) expect([...held], `${file}: expected seal ${s}`).toContain(s);
        const extra = [...held].filter((s) => !want.seals!.includes(s));
        expect(extra, `${file}: unexpected seals`).toEqual([]);
      }
      if (want.poses?.left) expect([...poses.left], file).toContain(want.poses.left);
      if (want.poses?.right) expect([...poses.right], file).toContain(want.poses.right);
    });
  }
});
