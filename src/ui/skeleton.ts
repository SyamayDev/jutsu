import type { HandPose, HandSide, Vec2, Vec3 } from '../gestures/types';
import { HAND_CONNECTIONS } from '../gestures/types';
import { t } from '../i18n';

export interface SkeletonHand {
  side: HandSide;
  screen: readonly Vec2[];
  pose?: HandPose;
  palmCenter?: Vec2;
  palmNormal?: Vec3;
  fingerBend?: readonly number[];
  scale?: number;
}

const SIDE_COLOR: Record<HandSide, string> = { right: '#5cc8ff', left: '#b9c6ff' };

/** 2D overlay with the hand skeleton (setting) plus labels, palm normals and finger bends (debug). */
export class SkeletonOverlay {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private drawn = false;

  constructor(parent: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'overlay-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    parent.append(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(w * this.dpr));
    this.canvas.height = Math.max(1, Math.round(h * this.dpr));
  }

  clear(): void {
    if (!this.drawn) return;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.drawn = false;
  }

  draw(hands: readonly SkeletonHand[], debug: boolean): void {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawn = hands.length > 0;
    for (const hand of hands) {
      const p = hand.screen;
      const color = SIDE_COLOR[hand.side];
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 5;
      this.lines(p);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      this.lines(p);
      for (let i = 0; i < p.length; i++) {
        const q = p[i]!;
        ctx.fillStyle = i === 4 || i === 8 || i === 12 || i === 16 || i === 20 ? '#ffffff' : color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, i === 0 ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!debug) continue;
      const c = hand.palmCenter ?? p[9]!;
      if (hand.palmNormal) {
        const len = (hand.scale ?? 80) * 0.9;
        const n = hand.palmNormal;
        // z toward the camera is drawn as a filled dot, away as a ring.
        ctx.strokeStyle = '#ffd35a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x + n.x * len, c.y + n.y * len);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(c.x, c.y, 7, 0, Math.PI * 2);
        if (n.z < 0) {
          ctx.fillStyle = '#ffd35a';
          ctx.fill();
        } else {
          ctx.stroke();
        }
      }
      const label = `${t(hand.side === 'right' ? 'hud.right' : 'hud.left')} · ${hand.pose ?? '?'}`;
      const top = p.reduce((m, q) => Math.min(m, q.y), Infinity);
      ctx.font = '600 14px Inter Variable, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      const tw = ctx.measureText(label).width + 14;
      ctx.fillRect(c.x - tw / 2, top - 46, tw, 22);
      ctx.fillStyle = color;
      ctx.fillText(label, c.x, top - 30);
      if (hand.fingerBend) {
        ctx.font = '500 11px ui-monospace, monospace';
        ctx.fillStyle = '#e8eef6';
        const tips = [4, 8, 12, 16, 20];
        hand.fingerBend.forEach((b, i) => {
          const q = p[tips[i]!]!;
          ctx.fillText(String(Math.round(b)), q.x, q.y - 9);
        });
      }
    }
  }

  private lines(p: readonly Vec2[]): void {
    const ctx = this.ctx;
    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      const pa = p[a];
      const pb = p[b];
      if (!pa || !pb) continue;
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
    }
    ctx.stroke();
  }

  get size(): { w: number; h: number } {
    return { w: this.w, h: this.h };
  }

  /** Whether hands are currently drawn (tests). */
  get isDrawn(): boolean {
    return this.drawn;
  }

  destroy(): void {
    this.canvas.remove();
  }
}
