/**
 * One Euro filter (Casiez et al. 2012): low lag when moving fast, strong
 * smoothing when nearly still. `filterBank` handles many channels without
 * allocating per frame.
 */
export interface OneEuroParams {
  minCutoff: number;
  beta: number;
  dCutoff: number;
}

function alpha(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

export class OneEuroFilter {
  private x = 0;
  private dx = 0;
  private t = -1;

  constructor(private readonly p: OneEuroParams) {}

  /** @param tMs timestamp in milliseconds */
  filter(value: number, tMs: number): number {
    if (this.t < 0) {
      this.t = tMs;
      this.x = value;
      this.dx = 0;
      return value;
    }
    const dt = (tMs - this.t) / 1000;
    if (dt <= 0) return this.x;
    this.t = tMs;
    const rawDx = (value - this.x) / dt;
    this.dx += alpha(this.p.dCutoff, dt) * (rawDx - this.dx);
    const cutoff = this.p.minCutoff + this.p.beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (value - this.x);
    return this.x;
  }

  reset(): void {
    this.t = -1;
  }
}

/** N independent One Euro channels backed by typed arrays. */
export class OneEuroBank {
  private readonly x: Float64Array;
  private readonly dx: Float64Array;
  private t = -1;

  constructor(
    readonly size: number,
    private readonly p: OneEuroParams,
  ) {
    this.x = new Float64Array(size);
    this.dx = new Float64Array(size);
  }

  /** Filters `values` in place. All channels share the timestamp. */
  filter(values: Float64Array | number[], tMs: number): void {
    if (this.t < 0) {
      for (let i = 0; i < this.size; i++) {
        this.x[i] = values[i]!;
        this.dx[i] = 0;
      }
      this.t = tMs;
      return;
    }
    const dt = (tMs - this.t) / 1000;
    if (dt <= 0) {
      for (let i = 0; i < this.size; i++) values[i] = this.x[i]!;
      return;
    }
    this.t = tMs;
    const aD = alpha(this.p.dCutoff, dt);
    for (let i = 0; i < this.size; i++) {
      const prev = this.x[i]!;
      const rawDx = (values[i]! - prev) / dt;
      const dxi = this.dx[i]! + aD * (rawDx - this.dx[i]!);
      this.dx[i] = dxi;
      const cutoff = this.p.minCutoff + this.p.beta * Math.abs(dxi);
      const v = prev + alpha(cutoff, dt) * (values[i]! - prev);
      this.x[i] = v;
      values[i] = v;
    }
  }

  reset(): void {
    this.t = -1;
  }
}
