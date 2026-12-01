import { isRecord, readJSON, writeJSON } from '../app/storage';
import { JUTSU_IDS, type ScrollId } from '../jutsu/meta';

/** Casts needed to master a jutsu. */
export const MASTERY_THRESHOLD = 3;
const KEY = 'mastery';
const IDS: readonly ScrollId[] = [...JUTSU_IDS, 'combo'];

export type MasteryCounts = Record<ScrollId, number>;

function empty(): MasteryCounts {
  return Object.fromEntries(IDS.map((id) => [id, 0])) as MasteryCounts;
}

export function sanitizeMastery(raw: unknown): MasteryCounts {
  const out = empty();
  if (!isRecord(raw) || raw.v !== 1 || !isRecord(raw.counts)) return out;
  for (const id of IDS) {
    const n = raw.counts[id];
    if (typeof n === 'number' && Number.isFinite(n) && n >= 0) out[id] = Math.min(1e6, Math.floor(n));
  }
  return out;
}

/** Use counts per jutsu (persisted). A jutsu is mastered after MASTERY_THRESHOLD casts. */
export class MasteryStore {
  private counts: MasteryCounts;
  private readonly listeners = new Set<(id: ScrollId | null) => void>();

  constructor() {
    this.counts = readJSON(KEY, sanitizeMastery);
  }

  count(id: ScrollId): number {
    return this.counts[id];
  }

  mastered(id: ScrollId): boolean {
    return this.counts[id] >= MASTERY_THRESHOLD;
  }

  /** Mastered jutsu among the 10 (the combo is a bonus). */
  masteredCount(): number {
    return JUTSU_IDS.filter((id) => this.mastered(id)).length;
  }

  get allMastered(): boolean {
    return this.masteredCount() === JUTSU_IDS.length;
  }

  /** @returns true when this cast just made the jutsu mastered. */
  record(id: ScrollId): boolean {
    const before = this.mastered(id);
    this.counts[id] = Math.min(1e6, this.counts[id] + 1);
    writeJSON(KEY, { v: 1, counts: this.counts });
    for (const fn of [...this.listeners]) fn(id);
    return !before && this.mastered(id);
  }

  reset(): void {
    this.counts = empty();
    writeJSON(KEY, { v: 1, counts: this.counts });
    for (const fn of [...this.listeners]) fn(null);
  }

  subscribe(fn: (id: ScrollId | null) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}
