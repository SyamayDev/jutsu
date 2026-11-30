import type { HandSide, MediaPipeLabel } from './types';
import { otherSide } from './types';

/**
 * Turns MediaPipe's handedness label into the user's real hand.
 *
 * MediaPipe's hand model labels hands as if the input image were mirrored
 * (selfie view). The app always feeds the raw, un-mirrored camera frame, so the
 * label must be flipped (`isMirroredInput = false`). The display mirror setting
 * does not matter here: it only changes where things are drawn. `swap` is the
 * user's "Swap left/right hands" setting.
 */
export function resolveSide(label: MediaPipeLabel, isMirroredInput: boolean, swap: boolean): HandSide {
  const fromLabel: HandSide = label === 'Right' ? 'right' : 'left';
  const side = isMirroredInput ? fromLabel : otherSide(fromLabel);
  return swap ? otherSide(side) : side;
}

/** The label MediaPipe reports for `side` given how the frame was fed (inverse of resolveSide without swap). */
export function labelFor(side: HandSide, isMirroredInput: boolean): MediaPipeLabel {
  const visible = isMirroredInput ? side : otherSide(side);
  return visible === 'right' ? 'Right' : 'Left';
}

/**
 * Safety net for the label convention, which differs between MediaPipe docs and
 * versions and cannot be verified without a real camera. When two hands are
 * clearly apart, the subject's right hand is almost always on the LEFT of the
 * raw camera frame (a person facing the camera). If resolved sides contradict
 * that layout in nearly every qualifying frame, the convention is inverted.
 * Hysteresis (vote count + strong majority) means it settles once and never
 * flip-flops during normal use, including crossed-finger seals (wrists stay on
 * their natural sides).
 */
export class HandednessCalibrator {
  /** true = invert the label convention. */
  inverted = false;
  private votes: boolean[] = [];

  constructor(
    private readonly window = 90,
    private readonly minVotes = 45,
    private readonly majority = 0.85,
  ) {}

  /**
   * @param rightRawX raw-frame x (0..1) of the wrist resolved as the right hand
   * @param leftRawX raw-frame x of the wrist resolved as the left hand
   * @param handSize typical hand size in the same normalized units
   */
  observe(rightRawX: number, leftRawX: number, handSize: number): void {
    const gap = Math.abs(rightRawX - leftRawX);
    if (gap < Math.max(0.08, handSize * 1.2)) return;
    // Natural layout: right hand at smaller raw x than the left hand.
    const contradicts = rightRawX > leftRawX;
    this.votes.push(contradicts);
    if (this.votes.length > this.window) this.votes.shift();
    if (this.votes.length < this.minVotes) return;
    const share = this.votes.filter(Boolean).length / this.votes.length;
    if (share >= this.majority) {
      this.inverted = !this.inverted;
      this.votes = [];
    }
  }

  reset(): void {
    this.inverted = false;
    this.votes = [];
  }
}
