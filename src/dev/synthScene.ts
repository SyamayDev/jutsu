import type { RawHand, RawLandmark } from '../gestures/types';
import type { SynthHandSpec } from './synthHand';
import { synthHand } from './synthHand';

export const SCENE_W = 1280;
export const SCENE_H = 720;
export const MASK_W = 256;
export const MASK_H = 144;

export interface SceneState {
  hands: SynthHandSpec[];
  /** 0..1 */
  jawOpen: number;
  /** 0 open … 1 closed */
  eyesClosed: number;
  /** One eye (the left one on screen) closed: a wink, 0 … 1. */
  wink?: number;
  /** Whether the display is mirrored (synthetic hands are specified in display space). */
  mirror: boolean;
}

export interface SynthFace {
  /** Mouth centre in raw normalized video coordinates. */
  mouth: { x: number; y: number };
  /** Face height in normalized video units. */
  size: number;
  jawOpen: number;
  /** Iris centres in raw normalized video coordinates. */
  eyes: [{ x: number; y: number }, { x: number; y: number }];
  /** Iris radius as a fraction of the video height. */
  irisR: number;
  blink: number;
  blinkL: number;
  blinkR: number;
}

const HEAD = { x: 0.5, y: 0.3, rx: 0.1, ry: 0.135 };
const SHOULDER_Y = 0.56;
/** Eye offset from the head centre (before the aspect correction used when drawing). */
const EYE_DX = 0.038;
const SHOULDER_DX = 0.17;

/**
 * Procedural stand-in for a camera: a room, a mannequin-like person whose
 * hands follow the synthetic hand specs, a matching person mask and a mouth.
 * Everything is drawn in raw (un-mirrored) camera space, exactly like a real
 * webcam frame, so the full pipeline (cover crop, mirror, side resolution) is
 * exercised.
 */
export class SynthScene {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly maskCanvas: HTMLCanvasElement;
  private readonly mctx: CanvasRenderingContext2D;
  private readonly bg: HTMLCanvasElement;
  private hands: RawHand[] = [];
  private state: SceneState = { hands: [], jawOpen: 0, eyesClosed: 0, mirror: true };

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = SCENE_W;
    this.canvas.height = SCENE_H;
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = MASK_W;
    this.maskCanvas.height = MASK_H;
    this.mctx = this.maskCanvas.getContext('2d', { willReadFrequently: true })!;
    this.bg = this.paintBackground();
  }

  /** Hands (MediaPipe format) for the current state. */
  get rawHands(): RawHand[] {
    return this.hands;
  }

  get face(): SynthFace {
    const dx = EYE_DX * (SCENE_H / SCENE_W) * 1.8;
    return {
      mouth: { x: HEAD.x, y: HEAD.y + HEAD.ry * 0.52 },
      size: HEAD.ry * 2,
      jawOpen: this.state.jawOpen,
      eyes: [
        { x: HEAD.x - dx, y: HEAD.y - 0.005 },
        { x: HEAD.x + dx, y: HEAD.y - 0.005 },
      ],
      irisR: 0.0085,
      blink: (Math.max(this.state.eyesClosed, this.state.wink ?? 0) + this.state.eyesClosed) / 2,
      blinkL: Math.max(this.state.eyesClosed, this.state.wink ?? 0),
      blinkR: this.state.eyesClosed,
    };
  }

  setState(state: SceneState): void {
    this.state = state;
    this.hands = state.hands.map((h) =>
      synthHand(h, { mirror: state.mirror, aspect: SCENE_W / SCENE_H, noise: 0.002 }),
    );
  }

  /** Draws the current state into the video canvas. */
  draw(t: number): void {
    const ctx = this.ctx;
    ctx.drawImage(this.bg, 0, 0);
    // A slowly drifting light keeps the frame "alive" so the video stream always advances.
    const lx = SCENE_W * (0.2 + 0.03 * Math.sin(t / 1300));
    const g = ctx.createRadialGradient(lx, SCENE_H * 0.2, 10, lx, SCENE_H * 0.2, SCENE_H * 0.7);
    g.addColorStop(0, 'rgba(120,150,190,0.10)');
    g.addColorStop(1, 'rgba(120,150,190,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SCENE_W, SCENE_H);
    this.paintPerson(ctx, SCENE_W, SCENE_H, false);
  }

  /** Writes the person mask (0..1) at MASK_W × MASK_H, row 0 = top of the frame. */
  readMask(out: Float32Array): void {
    const m = this.mctx;
    m.fillStyle = '#000';
    m.fillRect(0, 0, MASK_W, MASK_H);
    this.paintPerson(m, MASK_W, MASK_H, true);
    const data = m.getImageData(0, 0, MASK_W, MASK_H).data;
    for (let i = 0; i < MASK_W * MASK_H; i++) out[i] = data[i * 4]! / 255;
  }

  private paintBackground(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = SCENE_W;
    c.height = SCENE_H;
    const g = c.getContext('2d')!;
    const wall = g.createLinearGradient(0, 0, 0, SCENE_H);
    wall.addColorStop(0, '#2a3442');
    wall.addColorStop(0.7, '#1d252f');
    wall.addColorStop(1, '#151b22');
    g.fillStyle = wall;
    g.fillRect(0, 0, SCENE_W, SCENE_H);
    // Window with soft daylight (left).
    g.fillStyle = '#4c6584';
    g.fillRect(70, 70, 250, 300);
    g.fillStyle = '#6f8db0';
    g.fillRect(84, 84, 106, 132);
    g.fillRect(200, 84, 106, 132);
    g.fillRect(84, 226, 106, 130);
    g.fillRect(200, 226, 106, 130);
    // Shelf with books (right).
    g.fillStyle = '#3b2c22';
    g.fillRect(930, 210, 300, 16);
    g.fillRect(930, 360, 300, 16);
    const books = ['#7a3b3b', '#3b5f7a', '#6d6a3a', '#3f6e55', '#6a4a78', '#a0703a'];
    for (let i = 0; i < 11; i++) {
      g.fillStyle = books[i % books.length]!;
      const h = 70 + ((i * 37) % 50);
      g.fillRect(945 + i * 25, 210 - h, 20, h);
      g.fillRect(950 + i * 25, 360 - (h - 10), 18, h - 10);
    }
    // Plant (right) and floor line.
    g.fillStyle = '#2f5240';
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.ellipse(1110 + Math.cos(i) * 40, 470 - i * 14, 46, 18, i * 0.7, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#4a3a2e';
    g.fillRect(1080, 520, 70, 90);
    g.fillStyle = '#12171d';
    g.fillRect(0, 620, SCENE_W, 100);
    return c;
  }

  private wrists(): { right: RawLandmark | null; left: RawLandmark | null } {
    const out: { right: RawLandmark | null; left: RawLandmark | null } = { right: null, left: null };
    this.state.hands.forEach((spec, i) => {
      out[spec.side] = this.hands[i]?.landmarks[0] ?? null;
    });
    return out;
  }

  /** Person: torso, arms, head, hands. In raw space the subject's right side is on the left. */
  private paintPerson(ctx: CanvasRenderingContext2D, W: number, H: number, mask: boolean): void {
    const skin = mask ? '#fff' : '#d4a184';
    const cloth = mask ? '#fff' : '#3c4c63';
    const clothDark = mask ? '#fff' : '#2e3b4e';
    const px = (x: number) => x * W;
    const py = (y: number) => y * H;
    const u = H; // unit for thicknesses

    // Torso.
    ctx.fillStyle = cloth;
    ctx.beginPath();
    ctx.moveTo(px(HEAD.x - SHOULDER_DX - 0.03), py(SHOULDER_Y + 0.04));
    ctx.quadraticCurveTo(
      px(HEAD.x),
      py(SHOULDER_Y - 0.06),
      px(HEAD.x + SHOULDER_DX + 0.03),
      py(SHOULDER_Y + 0.04),
    );
    ctx.lineTo(px(HEAD.x + SHOULDER_DX + 0.06), py(1.02));
    ctx.lineTo(px(HEAD.x - SHOULDER_DX - 0.06), py(1.02));
    ctx.closePath();
    ctx.fill();
    // Neck.
    ctx.fillStyle = skin;
    ctx.fillRect(
      px(HEAD.x - 0.035),
      py(HEAD.y + HEAD.ry * 0.7),
      0.07 * W,
      py(SHOULDER_Y - HEAD.y - HEAD.ry * 0.6),
    );

    // Arms: shoulder → elbow → wrist (subject's right arm is on the raw-frame left).
    const wr = this.wrists();
    const arm = (sideSign: number, wrist: RawLandmark | null) => {
      const sx = HEAD.x + sideSign * SHOULDER_DX;
      const sy = SHOULDER_Y + 0.02;
      const wx = wrist ? wrist.x : HEAD.x + sideSign * 0.27;
      const wy = wrist ? wrist.y : 1.15;
      const ex = (sx + wx) / 2 + sideSign * 0.07;
      const ey = Math.max(sy, wy) + 0.12;
      ctx.strokeStyle = clothDark;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.085 * u;
      ctx.beginPath();
      ctx.moveTo(px(sx), py(sy));
      ctx.lineTo(px(ex), py(ey));
      ctx.lineTo(px(wx), py(wy));
      ctx.stroke();
    };
    arm(-1, wr.right);
    arm(1, wr.left);

    // Head.
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(px(HEAD.x), py(HEAD.y), HEAD.rx * u, HEAD.ry * u, 0, 0, Math.PI * 2);
    ctx.fill();
    // The hair cap is part of the person (it is in the mask too).
    ctx.fillStyle = mask ? '#fff' : '#1e1a1a';
    ctx.beginPath();
    ctx.ellipse(
      px(HEAD.x),
      py(HEAD.y - HEAD.ry * 0.62),
      HEAD.rx * 1.02 * u,
      HEAD.ry * 0.5 * u,
      0,
      Math.PI,
      0,
    );
    ctx.fill();
    if (!mask) {
      ctx.fillStyle = '#26211f';
      ctx.strokeStyle = '#26211f';
      const both = this.state.eyesClosed > 0.5;
      const wink = (this.state.wink ?? 0) > 0.5;
      for (const dx of [-EYE_DX, EYE_DX]) {
        ctx.beginPath();
        if (both || (wink && dx < 0)) {
          // Closed eyelids: a short curved line.
          ctx.lineWidth = 0.0035 * u;
          ctx.ellipse(
            px(HEAD.x + dx * (H / W) * 1.8),
            py(HEAD.y - 0.007),
            0.012 * u,
            0.004 * u,
            0,
            0,
            Math.PI,
          );
          ctx.stroke();
        } else {
          ctx.ellipse(
            px(HEAD.x + dx * (H / W) * 1.8),
            py(HEAD.y - 0.005),
            0.011 * u,
            0.007 * u,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
      const face = this.face;
      const open = Math.max(0, Math.min(1, face.jawOpen));
      ctx.fillStyle = open > 0.05 ? '#3a1414' : '#8a5546';
      ctx.beginPath();
      ctx.ellipse(
        px(face.mouth.x),
        py(face.mouth.y),
        0.03 * u,
        (0.004 + 0.035 * open) * u,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    // Hands from the landmark skeleton.
    ctx.fillStyle = skin;
    ctx.strokeStyle = skin;
    for (const hand of this.hands) {
      const p = hand.landmarks;
      const palmW = Math.hypot((p[5]!.x - p[17]!.x) * W, (p[5]!.y - p[17]!.y) * H);
      ctx.beginPath();
      for (const [j, i] of [0, 1, 2, 5, 9, 13, 17].entries()) {
        const q = p[i]!;
        if (j === 0) ctx.moveTo(q.x * W, q.y * H);
        else ctx.lineTo(q.x * W, q.y * H);
      }
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = palmW * 0.27;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const chain of [
        [1, 2, 3, 4],
        [5, 6, 7, 8],
        [9, 10, 11, 12],
        [13, 14, 15, 16],
        [17, 18, 19, 20],
      ]) {
        ctx.beginPath();
        chain.forEach((i, j) => {
          const q = p[i]!;
          if (j === 0) ctx.moveTo(q.x * W, q.y * H);
          else ctx.lineTo(q.x * W, q.y * H);
        });
        ctx.stroke();
      }
      // Wrist joins the forearm.
      ctx.lineWidth = palmW * 0.8;
      ctx.beginPath();
      ctx.moveTo(p[0]!.x * W, p[0]!.y * H);
      ctx.lineTo(
        ((p[5]!.x + p[17]!.x) / 2) * W * 0.25 + p[0]!.x * W * 0.75,
        ((p[5]!.y + p[17]!.y) / 2) * H * 0.25 + p[0]!.y * H * 0.75,
      );
      ctx.stroke();
    }
  }
}
