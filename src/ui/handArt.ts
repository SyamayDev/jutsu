import type { ScrollId } from '../jutsu/meta';

/**
 * Simple line-art hands for the help panel and scroll. Each hand is drawn in a
 * local frame (wrist at 0,0, fingers toward −y, thumb on the −x side) and placed
 * with an SVG transform.
 */
type Pose = 'open' | 'fist' | 'two' | 'point' | 'thumb';

interface Finger {
  x: number;
  len: number;
  angle: number;
}

const FINGERS: Finger[] = [
  { x: -3.6, len: 8.2, angle: -8 },
  { x: -1.2, len: 9.4, angle: -2 },
  { x: 1.2, len: 8.8, angle: 3 },
  { x: 3.5, len: 6.6, angle: 10 },
];

function capsule(x: number, y: number, len: number, angle: number, w = 2.5): string {
  return `<rect x="${(x - w / 2).toFixed(2)}" y="${(y - len).toFixed(2)}" width="${w}" height="${len.toFixed(2)}" rx="${w / 2}" transform="rotate(${angle} ${x} ${y})"/>`;
}

function hand(pose: Pose, transform: string): string {
  const straight = (i: number) =>
    pose === 'open' || (pose === 'two' && i < 2) || (pose === 'point' && i === 0);
  let fingers = '';
  FINGERS.forEach((f, i) => {
    fingers += straight(i) ? capsule(f.x, -10.4, f.len, f.angle) : capsule(f.x, -10.4, 2.6, 0, 2.6);
  });
  const thumb =
    pose === 'open'
      ? capsule(-4.6, -4.6, 6.2, -48)
      : pose === 'thumb'
        ? capsule(-4.8, -5.6, 7.6, -90, 2.6)
        : capsule(-3.8, -6.5, 5.2, 62, 2.4);
  return (
    `<g transform="${transform}">` +
    `<path d="M-5 -10.4 Q-5.6 -2 -3.4 0.6 L3.4 0.6 Q5.6 -2 5 -10.4 Z"/>` +
    fingers +
    thumb +
    `</g>`
  );
}

function frame(body: string, extra = ''): string {
  return `<svg class="hand-art" viewBox="0 0 64 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" focusable="false">${body}${extra}</svg>`;
}

const arrow = (d: string) => `<path d="${d}" stroke-dasharray="2 2.2" opacity=".75"/>`;

export function gestureArt(id: ScrollId): string {
  switch (id) {
    case 'rasenshuriken':
      return frame(
        hand('open', 'translate(36 44) scale(1.55) scale(-1 1)'),
        '<circle cx="36" cy="10" r="4.2" opacity=".9"/><path d="M28 10a8 3.4 0 0 0 16 0M30 6l12 8M42 6 30 14" opacity=".55"/>',
      );
    case 'throw':
      return frame(
        hand('open', 'translate(30 44) scale(1.45) scale(-1 1)'),
        arrow('M44 24h12m-3-3 3 3-3 3') + arrow('M44 16l9-7m-1 3.5 1-3.5-3.5-.4'),
      );
    case 'chidori':
      return frame(
        hand('open', 'translate(32 44) scale(1.55)'),
        '<path d="M22 12l4 3-3 2 5 4M42 9l-3 4 3 1-4 5" opacity=".85"/>',
      );
    case 'eiso':
      return frame(
        hand('point', 'translate(26 44) scale(1.5)'),
        '<path d="M24 14l6-9 3 4 6-8 2 3 8-4" opacity=".85"/>',
      );
    case 'kageBunshin':
      return frame(
        hand('two', 'translate(25 42) rotate(38) scale(1.35)') +
          hand('two', 'translate(39 42) rotate(-52) scale(1.35) scale(-1 1)'),
      );
    case 'taju':
      return frame(
        hand('two', 'translate(25 42) rotate(38) scale(1.35)') +
          hand('two', 'translate(39 42) rotate(-52) scale(1.35) scale(-1 1)'),
        '<circle cx="54" cy="10" r="6" opacity=".7"/><path d="M54 6v4l2.6 1.6" opacity=".7"/>',
      );
    case 'kawarimi':
      return frame(
        hand('two', 'translate(20 46) rotate(22) scale(1.4)') +
          hand('two', 'translate(44 46) rotate(-22) scale(1.4) scale(-1 1)'),
      );
    case 'odama':
      return frame(
        hand('open', 'translate(12 40) rotate(70) scale(1.3)') +
          hand('open', 'translate(52 40) rotate(-70) scale(1.3) scale(-1 1)'),
        '<circle cx="32" cy="26" r="9" opacity=".8"/><path d="M26 26a6 6 0 0 1 9-5" opacity=".6"/>',
      );
    case 'katon':
      return frame(
        hand('two', 'translate(22 46) scale(1.45) scale(-1 1)'),
        '<circle cx="46" cy="18" r="9" opacity=".7"/><ellipse cx="46" cy="21.5" rx="3.6" ry="2.8" opacity=".9"/>' +
          '<path d="M42.6 15h1.6M47.8 15h1.6" opacity=".8"/><path d="M50 22q6 -2 10 2M50 24q5 2 9 6" opacity=".7"/>',
      );
    case 'chakra':
      return frame(
        hand('fist', 'translate(24 40) scale(1.5)') + hand('fist', 'translate(40 40) scale(1.5) scale(-1 1)'),
        '<path d="M14 10q4 4 0 8M50 10q-4 4 0 8M32 4v5" opacity=".7"/>',
      );
    case 'sharingan':
      return frame(
        '<path d="M8 24q12 -12 24 0q-12 12 -24 0z"/><path d="M32 24q12 -12 24 0q-12 12 -24 0z"/>',
        '<circle cx="20" cy="24" r="4.4"/><circle cx="20" cy="24" r="1.3" fill="currentColor"/>' +
          '<circle cx="44" cy="24" r="4.4"/><circle cx="44" cy="24" r="1.3" fill="currentColor"/>' +
          '<path d="M20 19.4l1.2 1.4M24 25.6l-1.8.3M17 27.3l.5-1.7M44 19.4l1.2 1.4M48 25.6l-1.8.3M41 27.3l.5-1.7" opacity=".85"/>',
      );
    case 'shinraTensei':
      return frame(
        hand('open', 'translate(18 44) scale(1.3)') + hand('open', 'translate(46 44) scale(1.3) scale(-1 1)'),
        '<circle cx="32" cy="22" r="6" opacity=".55"/><circle cx="32" cy="22" r="12" opacity=".35"/><circle cx="32" cy="22" r="18" opacity=".18"/>',
      );
    case 'kamui':
      return frame(
        hand('point', 'translate(22 46) scale(1.45) scale(-1 1)'),
        '<path d="M44 14a6 6 0 1 1 -6 6a9 9 0 0 1 9 -9a12 12 0 0 1 12 12" opacity=".8"/><circle cx="44" cy="20" r="1.6" fill="currentColor"/>',
      );
    case 'amaterasu':
      return frame(
        '<path d="M8 20q12 -12 24 0q-12 12 -24 0z"/><circle cx="20" cy="20" r="4.4"/><path d="M20 16.2l1.6 3.4-3.4 1.4M23.4 21.6l-3.6.4" opacity=".85"/>' +
          '<path d="M34 20q11 6 22 0"/>',
        '<path d="M8 46q2-8 6-6q-1-6 4-9q0 6 4 6q2-7 7-8q-2 6 2 9q3-3 6-2q-2 5 2 6q2-5 7-5q-2 4 1 9" fill="currentColor" opacity=".55"/>',
      );
    case 'susanoo':
      return frame(
        hand('fist', 'translate(26 42) scale(1.3)') + hand('fist', 'translate(38 42) scale(1.3) scale(-1 1)'),
        '<path d="M32 4v20" opacity=".8"/>' +
          '<path d="M32 7q-14 -2 -18 9M32 7q14 -2 18 9M32 13q-15 -1 -20 10M32 13q15 -1 20 10M32 19q-14 0 -18 10M32 19q14 0 18 10" opacity=".65"/>',
      );
    case 'kirin':
      return frame(
        hand('open', 'translate(30 46) scale(1.25)'),
        '<path d="M12 8q4-6 10-3q4-5 10-1q6-3 9 2q6 0 5 5h-34q-4-1 0-3z" opacity=".7"/>' +
          '<path d="M34 12l-4 7h4l-5 8" stroke-width="1.8"/>',
      );
    case 'hachimon':
      return frame(
        hand('thumb', 'translate(26 30) rotate(90) scale(1.45)'),
        '<path d="M44 30q-3-4 0-8t0-8M50 32q-3-4 0-8t0-8M56 30q-3-4 0-8" opacity=".7"/>',
      );
    case 'combo':
      return frame(
        '<circle cx="16" cy="14" r="4"/><path d="M10 34v-8a6 6 0 0 1 12 0v8"/>' +
          '<circle cx="32" cy="12" r="4.6"/><path d="M25 34v-9a7 7 0 0 1 14 0v9"/>' +
          '<circle cx="48" cy="14" r="4"/><path d="M42 34v-8a6 6 0 0 1 12 0v8"/>',
        '<circle cx="16" cy="40" r="2.5" opacity=".8"/><circle cx="32" cy="40" r="3" opacity=".9"/><circle cx="48" cy="40" r="2.5" opacity=".8"/>',
      );
  }
}
