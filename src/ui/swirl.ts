/**
 * Light chakra swirl for the start screen (canvas 2D, half resolution, ~30 fps,
 * paused when hidden). Renders a single still frame with reduced motion.
 */
interface Mote {
  a: number;
  r: number;
  speed: number;
  size: number;
  hue: number;
}

export class Swirl {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private motes: Mote[] = [];
  private raf = 0;
  private last = 0;
  private running = false;
  private cx = 0.5;
  private cy = 0.32;
  private readonly still: boolean;
  private readonly onVis = () => {
    if (document.hidden) this.pause();
    else if (this.running) this.loop(performance.now());
  };

  constructor(reducedMotion: boolean) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'start-swirl';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    this.still = reducedMotion;
    for (let i = 0; i < 90; i++) this.motes.push(this.spawn(true));
    document.addEventListener('visibilitychange', this.onVis);
  }

  private spawn(anywhere: boolean): Mote {
    return {
      a: Math.random() * Math.PI * 2,
      r: anywhere ? 0.08 + Math.random() * 0.9 : 0.85 + Math.random() * 0.2,
      speed: 0.25 + Math.random() * 0.5,
      size: 0.6 + Math.random() * 1.6,
      hue: 190 + Math.random() * 25,
    };
  }

  setCenter(x: number, y: number): void {
    this.cx = x;
    this.cy = y;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.resize();
    if (this.still) {
      for (let i = 0; i < 40; i++) this.step(1 / 30);
      return;
    }
    this.loop(performance.now());
  }

  private pause(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  stop(): void {
    this.running = false;
    this.pause();
  }

  resize(): void {
    const w = Math.max(1, Math.round(window.innerWidth / 2));
    const h = Math.max(1, Math.round(window.innerHeight / 2));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  private loop = (now: number): void => {
    if (!this.running || document.hidden) return;
    this.raf = requestAnimationFrame(this.loop);
    if (now - this.last < 33) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
  };

  private step(dt: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const { width: w, height: h } = this.canvas;
    const cx = this.cx * w;
    const cy = this.cy * h;
    const R = Math.min(w, h) * 0.62;

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(10, 13, 18, 0.16)';
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.55);
    glow.addColorStop(0, 'rgba(92, 200, 255, 0.05)');
    glow.addColorStop(1, 'rgba(92, 200, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i]!;
      const prevX = cx + Math.cos(m.a) * m.r * R;
      const prevY = cy + Math.sin(m.a) * m.r * R * 0.62;
      // Inner motes orbit faster and drift inward: a slow spiral.
      m.a += dt * m.speed * (0.9 / (0.25 + m.r));
      m.r -= dt * 0.018 * (0.4 + m.speed);
      if (m.r < 0.06) Object.assign(m, this.spawn(false));
      const x = cx + Math.cos(m.a) * m.r * R;
      const y = cy + Math.sin(m.a) * m.r * R * 0.62;
      const alpha = Math.min(1, (1 - m.r) * 1.3) * 0.55;
      ctx.strokeStyle = `hsla(${m.hue}, 100%, 72%, ${alpha.toFixed(3)})`;
      ctx.lineWidth = m.size;
      ctx.beginPath();
      ctx.moveTo(prevX, prevY);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  }

  destroy(): void {
    this.stop();
    document.removeEventListener('visibilitychange', this.onVis);
    this.canvas.remove();
    this.ctx = null;
  }
}
