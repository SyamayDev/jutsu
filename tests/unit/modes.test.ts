// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_PREFIX } from '../../src/app/storage';
import { JUTSU_IDS, jutsuMeta } from '../../src/jutsu/meta';
import { EXAM_LENGTH, Exam, rankFor, sanitizeBest } from '../../src/modes/challenge';
import { MASTERY_THRESHOLD, MasteryStore, sanitizeMastery } from '../../src/modes/mastery';
import { seededRandom } from '../../src/dev/synthHand';

const CAPS = { segmentation: true, face: true };

describe('mastery', () => {
  beforeEach(() => localStorage.clear());

  it('counts casts and masters a jutsu at the threshold', () => {
    const m = new MasteryStore();
    for (let i = 1; i < MASTERY_THRESHOLD; i++) expect(m.record('chidori')).toBe(false);
    expect(m.mastered('chidori')).toBe(false);
    expect(m.record('chidori')).toBe(true);
    expect(m.mastered('chidori')).toBe(true);
    // Only the cast that crosses the threshold reports "newly mastered".
    expect(m.record('chidori')).toBe(false);
    expect(m.count('chidori')).toBe(MASTERY_THRESHOLD + 1);
    expect(m.masteredCount()).toBe(1);
  });

  it('persists across instances', () => {
    const a = new MasteryStore();
    a.record('katon');
    a.record('combo');
    const b = new MasteryStore();
    expect(b.count('katon')).toBe(1);
    expect(b.count('combo')).toBe(1);
  });

  it('the combo is a bonus: "all mastered" means every jutsu', () => {
    const m = new MasteryStore();
    for (const id of JUTSU_IDS) for (let i = 0; i < MASTERY_THRESHOLD; i++) m.record(id);
    expect(m.allMastered).toBe(true);
    expect(m.masteredCount()).toBe(JUTSU_IDS.length);
    expect(m.mastered('combo')).toBe(false);
  });

  it('notifies subscribers and resets', () => {
    const m = new MasteryStore();
    const seen: (string | null)[] = [];
    const off = m.subscribe((id) => seen.push(id));
    m.record('odama');
    m.reset();
    off();
    m.record('odama');
    expect(seen).toEqual(['odama', null]);
    expect(new MasteryStore().count('odama')).toBe(1);
  });

  it('ignores corrupt or hostile data', () => {
    expect(sanitizeMastery(null).chidori).toBe(0);
    expect(sanitizeMastery({ v: 2, counts: { chidori: 5 } }).chidori).toBe(0);
    const s = sanitizeMastery({
      v: 1,
      counts: { chidori: -3, katon: 'x', odama: 2.7, throw: 1e12, bogus: 9 },
    });
    expect(s.chidori).toBe(0);
    expect(s.katon).toBe(0);
    expect(s.odama).toBe(2);
    expect(s.throw).toBe(1e6);
    expect('bogus' in s).toBe(false);
    localStorage.setItem(`${STORAGE_PREFIX}mastery`, '{broken');
    expect(() => new MasteryStore()).not.toThrow();
  });
});

describe('Chūnin Exam', () => {
  beforeEach(() => localStorage.clear());

  it('ranks by total time: S < 25 s, A < 40 s, B < 60 s, C otherwise', () => {
    expect(rankFor(0)).toBe('S');
    expect(rankFor(24_999)).toBe('S');
    expect(rankFor(25_000)).toBe('A');
    expect(rankFor(39_999)).toBe('A');
    expect(rankFor(40_000)).toBe('B');
    expect(rankFor(59_999)).toBe('B');
    expect(rankFor(60_000)).toBe('C');
    expect(rankFor(600_000)).toBe('C');
  });

  it('picks 5 distinct jutsu and leaves out the ones the device cannot do', () => {
    for (let seed = 1; seed < 40; seed++) {
      const exam = new Exam(seededRandom(seed));
      const all = exam.pick({ segmentation: true, face: true });
      expect(all).toHaveLength(EXAM_LENGTH);
      expect(new Set(all).size).toBe(EXAM_LENGTH);
      const limited = exam.pick({ segmentation: false, face: false });
      expect(limited).toHaveLength(EXAM_LENGTH);
      for (const id of limited) expect(jutsuMeta(id).requires).toEqual([]);
    }
  });

  it('runs through the targets, ignores wrong jutsu and saves the best time', () => {
    const exam = new Exam();
    const targets = ['chidori', 'eiso', 'odama', 'katon', 'throw'] as const;
    exam.start(1000, CAPS, [...targets]);
    expect(exam.target).toBe('chidori');
    expect(exam.performed('odama', 1500)).toBe('miss');
    expect(exam.performed('chidori', 3000)).toBe('hit');
    expect(exam.target).toBe('eiso');
    expect(exam.elapsed(4000)).toBe(3000);
    exam.performed('eiso', 6000);
    exam.performed('odama', 9000);
    exam.performed('katon', 15_000);
    expect(exam.performed('throw', 31_000)).toBe('done');
    const s = exam.state;
    expect(s.phase).toBe('done');
    if (s.phase !== 'done') return;
    expect(s.total).toBe(30_000);
    expect(s.rank).toBe('A');
    expect(s.newRecord).toBe(true);
    expect(new Exam().best).toBe(30_000);

    // A slower run is not a record; a faster one is.
    const again = new Exam();
    again.start(0, CAPS, ['chidori']);
    again.performed('chidori', 45_000);
    expect(again.state.phase === 'done' && again.state.newRecord).toBe(false);
    expect(new Exam().best).toBe(30_000);
  });

  it('cancel and reset', () => {
    const exam = new Exam();
    exam.start(0, CAPS, ['chidori']);
    exam.cancel();
    expect(exam.state.phase).toBe('idle');
    expect(exam.performed('chidori', 10)).toBe('miss');
    exam.start(0, CAPS, ['chidori']);
    exam.performed('chidori', 20_000);
    exam.resetRecord();
    expect(exam.best).toBeNull();
    expect(new Exam().best).toBeNull();
  });

  it('ignores corrupt records', () => {
    expect(sanitizeBest(null)).toBeNull();
    expect(sanitizeBest({ v: 1, best: -5 })).toBeNull();
    expect(sanitizeBest({ v: 1, best: 'fast' })).toBeNull();
    expect(sanitizeBest({ v: 1, best: Infinity })).toBeNull();
    expect(sanitizeBest({ v: 1, best: 12_345 })).toBe(12_345);
    localStorage.setItem(`${STORAGE_PREFIX}exam`, 'nope');
    expect(new Exam().best).toBeNull();
  });
});
