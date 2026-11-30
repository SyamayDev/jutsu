import type { SealKey } from './config';
import type { HoldPhase, JutsuPhase } from './stateMachine';

export interface ArbiterInput {
  kawarimi: JutsuPhase;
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

/** Ram > Tiger > Cross > Two fists > Ball. */
export const SEAL_PRIORITY: readonly SealKey[] = ['ram', 'tiger', 'cross', 'fists', 'ball'];

/**
 * Pure priority rules (section 3.5):
 *  1. Kawarimi active (until the user reappears) blocks everything else.
 *  2. Katon charging/active blocks the hand effects (clones and aura continue).
 *  3. A two-hand seal charging/held blocks the one-hand effects; only the
 *     highest-priority seal may charge.
 *  4. One-hand effects: right open → Rasenshuriken, left open → Chidori,
 *     left point → Eisō; both sides may run together.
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
  for (const k of SEAL_PRIORITY) allowSeal[k] = !blockAll && (seal === null || seal === k);
  // While Katon is charging, the Tiger seal itself stays allowed so it can complete.
  return {
    blockAll,
    handEffects: !blockAll && !katonBusy,
    oneHand: !blockAll && !katonBusy && seal === null,
    seal: blockAll ? null : seal,
    allowSeal,
  };
}
