import type { SealKey } from './config';
import type { HoldPhase, JutsuPhase } from './stateMachine';

export interface ArbiterInput {
  kawarimi: JutsuPhase;
  /** Katon's phase while it fires ('idle' while it only waits, charged, for the mouth). */
  katon: JutsuPhase;
  /** Hold phase of each two-hand seal this tick (before arbitration). */
  seals: Record<SealKey, HoldPhase>;
}

export interface ArbiterOutput {
  /** Kawarimi active: every other jutsu is blocked until the user reappears. */
  blockAll: boolean;
  /** Rasenshuriken, throw, Chidori, Eisō, Ōdama (blocked by Katon). */
  handEffects: boolean;
  /** Single-hand effects (blocked by any seal that is charging or held). */
  oneHand: boolean;
  /** The one seal allowed to charge/hold this tick (highest priority), or null. */
  seal: SealKey | null;
  allowSeal: Record<SealKey, boolean>;
}

/** Ram > Tiger > Cross > Two fists > Ball > Push. */
export const SEAL_PRIORITY: readonly SealKey[] = ['ram', 'tiger', 'cross', 'fists', 'ball', 'push'];

/**
 * Pure priority rules (section 3.5, tightened after real-camera testing: one
 * jutsu at a time):
 *  1. Kawarimi active (until the user reappears) blocks everything else.
 *  2. Katon firing blocks the hand effects and every seal.
 *  3. A two-hand seal charging/held blocks the one-hand effects; only the
 *     highest-priority seal may charge.
 *  4. One-hand jutsu (right open → Rasenshuriken, right two → Katon, right
 *     point → Kamui, left open → Chidori, left point → Eisō) — only one at a
 *     time (see pickOneHand).
 */
export function arbitrate(input: ArbiterInput): ArbiterOutput {
  const blockAll = input.kawarimi === 'active' || input.kawarimi === 'releasing';
  const katonBusy = input.katon === 'charging' || input.katon === 'active';
  let seal: SealKey | null = null;
  for (const k of SEAL_PRIORITY) {
    if (input.seals[k] !== 'idle') {
      seal = k;
      break;
    }
  }
  const allowSeal = {} as Record<SealKey, boolean>;
  for (const k of SEAL_PRIORITY) allowSeal[k] = !blockAll && !katonBusy && (seal === null || seal === k);
  return {
    blockAll,
    handEffects: !blockAll && !katonBusy,
    oneHand: !blockAll && !katonBusy && seal === null,
    seal: blockAll ? null : seal,
    allowSeal,
  };
}

export type OneHandJutsu = 'rasenshuriken' | 'katon' | 'kamui' | 'chidori' | 'eiso';
/** Hand jutsu that can be on stage: the one-hand ones, Ōdama (both palms) and the throw. */
export type HandJutsu = OneHandJutsu | 'odama' | 'throw';

/** Right hand first, then the left hand's jutsu, when several start in the same instant. */
export const ONE_HAND_ORDER: readonly OneHandJutsu[] = ['rasenshuriken', 'katon', 'kamui', 'chidori', 'eiso'];

/**
 * One hand jutsu at a time. The jutsu already on stage keeps it while its sign
 * is held (the others wait, even if their sign shows up too); Ōdama and the
 * throw block the others; otherwise the first wish in ONE_HAND_ORDER starts.
 * @param onStage the hand jutsu currently charging or active
 * @param wish whether each one-hand sign is being shown (and allowed) this tick
 */
export function pickOneHand(
  onStage: HandJutsu | null,
  wish: Readonly<Record<OneHandJutsu, boolean>>,
): OneHandJutsu | null {
  if (onStage === 'odama' || onStage === 'throw') return null;
  if (onStage) return wish[onStage] ? onStage : null;
  for (const id of ONE_HAND_ORDER) if (wish[id]) return id;
  return null;
}
