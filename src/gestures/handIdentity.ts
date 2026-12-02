import type { HandSide, Vec2 } from './types';

/** What the identity tracker needs per detected hand (display space). */
export interface IdentityInput {
  /** Palm centre (px). */
  palm: Vec2;
  /** Hand size: wrist → middle MCP (px). */
  scale: number;
  /** Side from MediaPipe's label (convention-corrected, before the user's swap setting). */
  label: HandSide;
  /** MediaPipe handedness score 0..1. */
  score: number;
}

/** The user's body: centre line x and a typical half-width (px), from the face or the person mask. */
export interface BodyRef {
  x: number;
  half: number;
}

export interface IdentityContext {
  /** null = no body reference: labels and tracking only. */
  body: BodyRef | null;
  /** The user's right hand appears on the right of the screen (mirror on, subject facing the camera). */
  rightOnRight: boolean;
}

export interface IdentityResult {
  side: HandSide;
  /** Track id: the same physical hand keeps its id while it is tracked. */
  id: number;
}

export const IDENTITY = {
  /** A track survives this long without a detection (short drop-outs keep the side). */
  keepMs: 600,
  /** Max jump between frames for the same hand, in hand sizes. */
  gate: 3,
  /** Belief clamp, and how far the belief must go the other way to flip an established side. */
  maxBelief: 8,
  flipAt: 3,
  /**
   * A hand that has just appeared (in the middle, where its position says little) may still be
   * corrected quickly: its side flips at this margin, well before a one-hand jutsu could start.
   */
  youngMs: 400,
  flipAtYoung: 0.6,
  /** Per-frame evidence weights (log-odds units). */
  label: 0.5,
  position: 1.2,
  pair: 1.2,
  /** A new hand starts mostly from where it appears. */
  initPosition: 3,
  /** |offset from the body centre| below this (in body half-widths) says nothing. */
  deadZone: 0.15,
} as const;

interface Track {
  id: number;
  /** Log-odds that this is the right hand. */
  belief: number;
  side: HandSide;
  palm: Vec2;
  /** Palm velocity (px/ms): crossing hands are told apart by where each was heading. */
  vx: number;
  vy: number;
  scale: number;
  t: number;
  born: number;
}

const sign = (s: HandSide) => (s === 'right' ? 1 : -1);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Keeps each physical hand on one side for as long as it is tracked.
 *
 * MediaPipe's handedness label is decided per frame and flickers (a raised
 * right hand can read "left" for a few frames, two overlapping hands can both
 * read "right"). Instead of trusting it frame by frame, every hand is followed
 * as a track (nearest position) with a belief that sums evidence over time:
 *  - where it is relative to the body (a raised right hand sits on the user's
 *    right of the face) — the strongest cue, decisive when a hand appears,
 *  - which of two hands is further right,
 *  - the label itself (weak).
 * An established side flips only after sustained contrary evidence, and two
 * hands never share a side.
 */
export class HandIdentity {
  private tracks: Track[] = [];
  private nextId = 1;

  assign(dets: readonly IdentityInput[], t: number, ctx: IdentityContext): IdentityResult[] {
    this.tracks = this.tracks.filter((tr) => t - tr.t <= IDENTITY.keepMs && t >= tr.t);
    const matched = this.associate(dets, t);
    const used: Track[] = [];
    for (let i = 0; i < dets.length; i++) {
      const d = dets[i]!;
      const ev = this.evidence(d, dets, i, ctx);
      let tr = matched[i] ?? null;
      if (tr) {
        const dt = t - tr.t;
        if (dt > 0 && dt < 200) {
          tr.vx = tr.vx * 0.5 + ((d.palm.x - tr.palm.x) / dt) * 0.5;
          tr.vy = tr.vy * 0.5 + ((d.palm.y - tr.palm.y) / dt) * 0.5;
        } else {
          tr.vx = 0;
          tr.vy = 0;
        }
        tr.belief = clamp(
          tr.belief + ev.label + ev.position * IDENTITY.position + ev.pair,
          -IDENTITY.maxBelief,
          IDENTITY.maxBelief,
        );
        const flipAt = t - tr.born < IDENTITY.youngMs ? IDENTITY.flipAtYoung : IDENTITY.flipAt;
        if (tr.belief >= flipAt) tr.side = 'right';
        else if (tr.belief <= -flipAt) tr.side = 'left';
      } else {
        const belief = ev.label + ev.position * IDENTITY.initPosition + ev.pair;
        tr = {
          id: this.nextId++,
          belief,
          side: belief > 0 ? 'right' : belief < 0 ? 'left' : d.label,
          palm: d.palm,
          vx: 0,
          vy: 0,
          scale: d.scale,
          t,
          born: t,
        };
        this.tracks.push(tr);
      }
      tr.palm = d.palm;
      tr.scale = d.scale;
      tr.t = t;
      used.push(tr);
    }
    if (used.length === 2 && used[0]!.side === used[1]!.side) this.separate(used[0]!, used[1]!, dets, ctx);
    return used.map((tr) => ({ side: tr.side, id: tr.id }));
  }

  /** Two hands claim the same side: the stronger belief keeps it (ties: the one further right is right). */
  private separate(a: Track, b: Track, dets: readonly IdentityInput[], ctx: IdentityContext): void {
    let aRight: boolean;
    if (a.belief !== b.belief) aRight = a.belief > b.belief;
    else aRight = (dets[0]!.palm.x - dets[1]!.palm.x) * (ctx.rightOnRight ? 1 : -1) >= 0;
    const [r, l] = aRight ? [a, b] : [b, a];
    if (r.side !== 'right') {
      r.side = 'right';
      r.belief = Math.max(r.belief, 0.5);
    }
    if (l.side !== 'left') {
      l.side = 'left';
      l.belief = Math.min(l.belief, -0.5);
    }
  }

  /**
   * Each detection → the existing track it continues (or null): cheapest total
   * distance to where each track was heading (a short constant-velocity guess).
   */
  private associate(dets: readonly IdentityInput[], t: number): (Track | null)[] {
    const cost = (d: IdentityInput, tr: Track) => {
      const dt = Math.min(100, Math.max(0, t - tr.t));
      const px = tr.palm.x + tr.vx * dt;
      const py = tr.palm.y + tr.vy * dt;
      return Math.hypot(d.palm.x - px, d.palm.y - py) / Math.max(1, tr.scale, d.scale);
    };
    let best: (Track | null)[] = dets.map(() => null);
    let bestCost = dets.length * IDENTITY.gate;
    const pick: (Track | null)[] = [];
    const visit = (i: number, total: number) => {
      if (total >= bestCost) return;
      if (i === dets.length) {
        bestCost = total;
        best = pick.slice();
        return;
      }
      // Unmatched (a new hand) costs as much as the gate.
      pick[i] = null;
      visit(i + 1, total + IDENTITY.gate);
      for (const tr of this.tracks) {
        if (pick.slice(0, i).includes(tr)) continue;
        const c = cost(dets[i]!, tr);
        if (c > IDENTITY.gate) continue;
        pick[i] = tr;
        visit(i + 1, total + c);
      }
      pick.length = i;
    };
    visit(0, 0);
    return best;
  }

  private evidence(
    d: IdentityInput,
    dets: readonly IdentityInput[],
    i: number,
    ctx: IdentityContext,
  ): { label: number; position: number; pair: number } {
    const label = sign(d.label) * IDENTITY.label * clamp((d.score - 0.5) * 2, 0, 1);
    const body = ctx.body;
    if (!body) return { label, position: 0, pair: 0 };
    const dir = ctx.rightOnRight ? 1 : -1;
    const u = (d.palm.x - body.x) / Math.max(1, body.half);
    const position = Math.sign(u) * Math.max(0, Math.min(1.5, Math.abs(u)) - IDENTITY.deadZone) * dir;
    let pair = 0;
    if (dets.length === 2) {
      const o = dets[1 - i]!;
      const S = Math.max(1, (d.scale + o.scale) / 2);
      const dx = (d.palm.x - o.palm.x) / S;
      if (Math.abs(dx) > 0.6) pair = IDENTITY.pair * clamp(dx / 2, -1, 1) * dir;
    }
    return { label, position, pair };
  }

  /** Current tracks (debug HUD). */
  describe(): string {
    return this.tracks.map((tr) => `${tr.side[0]}${tr.belief.toFixed(1)}`).join(' ') || '—';
  }

  reset(): void {
    this.tracks = [];
  }
}
