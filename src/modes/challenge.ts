import { isRecord, readJSON, writeJSON } from '../app/storage';
import { JUTSU_IDS, jutsuMeta, type JutsuId, type Requirement } from '../jutsu/meta';

/** What this device can do (jutsu needing something missing are left out). */
export type Capabilities = Record<Requirement, boolean>;

export const EXAM_LENGTH = 5;
const KEY = 'exam';

export type Rank = 'S' | 'A' | 'B' | 'C';

/** S < 25 s, A < 40 s, B < 60 s, C otherwise. */
export function rankFor(totalMs: number): Rank {
  const s = totalMs / 1000;
  if (s < 25) return 'S';
  if (s < 40) return 'A';
  if (s < 60) return 'B';
  return 'C';
}

export function sanitizeBest(raw: unknown): number | null {
  if (!isRecord(raw) || raw.v !== 1) return null;
  const b = raw.best;
  return typeof b === 'number' && Number.isFinite(b) && b > 0 ? b : null;
}

export type ExamState =
  | { phase: 'idle' }
  | { phase: 'running'; targets: JutsuId[]; index: number; startedAt: number; splits: number[] }
  | { phase: 'done'; targets: JutsuId[]; total: number; rank: Rank; best: number | null; newRecord: boolean };

/**
 * Chūnin Exam: five random jutsu in a row, timed from the first card. Pure
 * logic; the UI feeds it activations and the current time.
 */
export class Exam {
  state: ExamState = { phase: 'idle' };
  best: number | null;

  constructor(private readonly rand: () => number = Math.random) {
    this.best = readJSON(KEY, sanitizeBest);
  }

  /** Picks 5 distinct jutsu; jutsu the device cannot do are left out. */
  pick(caps: Capabilities): JutsuId[] {
    const pool = JUTSU_IDS.filter((id) => jutsuMeta(id).requires.every((r) => caps[r]));
    const a = [...pool];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a.slice(0, EXAM_LENGTH);
  }

  start(now: number, caps: Capabilities, targets?: JutsuId[]): void {
    this.state = {
      phase: 'running',
      targets: targets ?? this.pick(caps),
      index: 0,
      startedAt: now,
      splits: [],
    };
  }

  get target(): JutsuId | null {
    return this.state.phase === 'running' ? (this.state.targets[this.state.index] ?? null) : null;
  }

  /** @returns 'hit' when it was the current target, 'done' when that finished the exam. */
  performed(id: JutsuId, now: number): 'miss' | 'hit' | 'done' {
    const s = this.state;
    if (s.phase !== 'running' || s.targets[s.index] !== id) return 'miss';
    s.splits.push(now - s.startedAt);
    s.index++;
    if (s.index < s.targets.length) return 'hit';
    const total = now - s.startedAt;
    const newRecord = this.best === null || total < this.best;
    if (newRecord) {
      this.best = total;
      writeJSON(KEY, { v: 1, best: total });
    }
    this.state = {
      phase: 'done',
      targets: s.targets,
      total,
      rank: rankFor(total),
      best: this.best,
      newRecord,
    };
    return 'done';
  }

  elapsed(now: number): number {
    return this.state.phase === 'running'
      ? now - this.state.startedAt
      : this.state.phase === 'done'
        ? this.state.total
        : 0;
  }

  cancel(): void {
    this.state = { phase: 'idle' };
  }

  resetRecord(): void {
    this.best = null;
    writeJSON(KEY, { v: 1, best: null });
  }
}
