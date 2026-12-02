import type { SealKey } from '../gestures/config';
import type { GestureFrame } from '../gestures/GestureEngine';
import type { HandPose, HandSide, Vec2 } from '../gestures/types';
import type { TKey } from '../i18n';
import { bindText, h } from './dom';

const POSE_KEY: Record<HandPose | 'none', TKey> = {
  open: 'hud.pose.open',
  fist: 'hud.pose.fist',
  two: 'hud.pose.two',
  point: 'hud.pose.point',
  unknown: 'hud.pose.unknown',
  none: 'hud.pose.none',
};

const SEAL_KEY: Record<SealKey, TKey> = {
  cross: 'hud.seal.cross',
  ram: 'hud.seal.ram',
  tiger: 'hud.seal.tiger',
  fists: 'hud.seal.fists',
  ball: 'hud.seal.ball',
  push: 'hud.seal.push',
};

/** Which jutsu a seal charges (its HUD ring only shows while that jutsu can start). */
const SEAL_JUTSU = {
  cross: 'kageBunshin',
  ram: 'kawarimi',
  tiger: 'kawarimi',
  fists: 'chakra',
  ball: 'odama',
  push: 'shinraTensei',
} as const;

const R = 30;
const C = 2 * Math.PI * R;
const CD = 2 * Math.PI * 28;

/**
 * Seal HUD: a chip per hand with its pose, a progress ring between the hands
 * while a seal charges, and the Katon prompt. Positions update every frame
 * with transforms only.
 */
export class Hud {
  readonly el: HTMLElement;
  private readonly chips: Record<HandSide, { el: HTMLElement; pose: HTMLElement; last: string }>;
  private readonly ring: HTMLElement;
  private readonly ringArc: SVGCircleElement;
  private readonly ringLabel: HTMLElement;
  private ringKey = '';
  private readonly prompt: HTMLElement;
  private readonly promptText: HTMLElement;
  private readonly hint: HTMLElement;
  private promptKey = '';
  private readonly countdown: HTMLElement;
  private readonly countdownArc: SVGCircleElement;
  visible = true;

  constructor(parent: HTMLElement) {
    const chip = (side: HandSide) => {
      const pose = h('span', { class: 'hud-chip-pose', i18n: 'hud.pose.none' });
      const el = h(
        'div',
        { class: `hud-chip hud-chip-${side}`, 'data-hand': side },
        h('span', { class: 'hud-chip-side', i18n: side === 'right' ? 'hud.right' : 'hud.left' }),
        pose,
      );
      return { el, pose, last: 'none' };
    };
    this.chips = { left: chip('left'), right: chip('right') };

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 80 80');
    svg.setAttribute('aria-hidden', 'true');
    const track = document.createElementNS(ns, 'circle');
    track.setAttribute('cx', '40');
    track.setAttribute('cy', '40');
    track.setAttribute('r', String(R));
    track.setAttribute('class', 'hud-ring-track');
    this.ringArc = document.createElementNS(ns, 'circle');
    this.ringArc.setAttribute('cx', '40');
    this.ringArc.setAttribute('cy', '40');
    this.ringArc.setAttribute('r', String(R));
    this.ringArc.setAttribute('class', 'hud-ring-arc');
    this.ringArc.setAttribute('stroke-dasharray', `${C} ${C}`);
    svg.append(track, this.ringArc);
    this.ringLabel = h('span', { class: 'hud-ring-label' });
    this.ring = h('div', { class: 'hud-ring', hidden: true, 'data-hud-ring': '' }, svg, this.ringLabel);

    this.promptText = h('span', { class: 'hud-prompt-text' });
    this.hint = h('span', { class: 'hud-prompt-hint', hidden: true, i18n: 'hud.noFace' });
    this.prompt = h('div', { class: 'hud-prompt', hidden: true, role: 'status' }, this.promptText, this.hint);

    const csvg = document.createElementNS(ns, 'svg');
    csvg.setAttribute('viewBox', '0 0 68 68');
    csvg.setAttribute('aria-hidden', 'true');
    const ctrack = document.createElementNS(ns, 'circle');
    ctrack.setAttribute('cx', '34');
    ctrack.setAttribute('cy', '34');
    ctrack.setAttribute('r', '28');
    ctrack.setAttribute('class', 'track');
    this.countdownArc = document.createElementNS(ns, 'circle');
    this.countdownArc.setAttribute('cx', '34');
    this.countdownArc.setAttribute('cy', '34');
    this.countdownArc.setAttribute('r', '28');
    this.countdownArc.setAttribute('class', 'arc');
    this.countdownArc.setAttribute('stroke-dasharray', `${CD} ${CD}`);
    csvg.append(ctrack, this.countdownArc);
    this.countdown = h('div', { class: 'hud-countdown', hidden: true, 'data-hud-countdown': '' }, csvg);

    this.el = h(
      'div',
      { class: 'hud', 'aria-hidden': 'false' },
      h('div', { class: 'hud-chips' }, this.chips.left.el, this.chips.right.el),
      this.ring,
      this.prompt,
      this.countdown,
    );
    parent.append(this.el);
  }

  setVisible(v: boolean): void {
    this.visible = v;
    this.el.classList.toggle('hud-off', !v);
  }

  update(f: GestureFrame): void {
    this.updatePrompt(f);
    if (!this.visible) return;
    for (const side of ['left', 'right'] as const) {
      const hand = f[side];
      const pose: HandPose | 'none' = hand ? hand.pose : 'none';
      const c = this.chips[side];
      if (c.last !== pose) {
        c.last = pose;
        bindText(c.pose, POSE_KEY[pose]);
        c.el.dataset.pose = pose;
      }
      c.el.classList.toggle('is-off', !hand);
    }
    this.updateRing(f);
  }

  private updateRing(f: GestureFrame): void {
    let key: TKey | null = null;
    let progress = 0;
    let at: Vec2 | null = null;
    for (const s of ['ram', 'tiger', 'cross', 'fists', 'ball', 'push'] as const) {
      const seal = f.seals[s];
      const j = f.jutsu[SEAL_JUTSU[s]];
      if (seal.phase === 'charging' && (j.phase === 'idle' || j.phase === 'charging')) {
        key = SEAL_KEY[s];
        progress = seal.progress;
        at = seal.center;
        break;
      }
    }
    // After Kage Bunshin starts, the same ring counts toward Tajū.
    if (!key && f.jutsu.taju.phase === 'charging' && f.seals.cross.center) {
      key = 'hud.seal.taju';
      progress = f.jutsu.taju.progress;
      at = f.seals.cross.center;
    }
    if (!key || !at) {
      this.ring.hidden = true;
      this.ringKey = '';
      return;
    }
    this.ring.hidden = false;
    if (this.ringKey !== key) {
      this.ringKey = key;
      bindText(this.ringLabel, key);
    }
    this.ringArc.setAttribute('stroke-dashoffset', String(C * (1 - progress)));
    this.ring.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
  }

  /** Katon charged → "Open your mouth!"; Shinra Tensei palms shown → "Push forward!". */
  private updatePrompt(f: GestureFrame): void {
    const k = f.jutsu.katon;
    const sh = f.jutsu.shinraTensei;
    let key: TKey | null = null;
    if (k.phase === 'active' && k.sub === 'charged') key = 'hud.openMouth';
    else if (sh.phase === 'charging' && sh.sub === 'ready') key = 'hud.pushForward';
    this.prompt.hidden = key === null;
    if (key === null) {
      this.promptKey = '';
      return;
    }
    if (this.promptKey !== key) {
      this.promptKey = key;
      bindText(this.promptText, key);
    }
    this.hint.hidden = key !== 'hud.openMouth' || !f.katon.noFace;
  }

  /** Kawarimi countdown ring (null hides it). Shown even when the seal HUD is off: it is part of the jutsu. */
  setCountdown(at: Vec2 | null, fraction: number): void {
    if (!at) {
      if (!this.countdown.hidden) this.countdown.hidden = true;
      return;
    }
    this.countdown.hidden = false;
    this.countdownArc.setAttribute('stroke-dashoffset', String(CD * (1 - fraction)));
    this.countdown.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
  }

  destroy(): void {
    this.el.remove();
  }
}
