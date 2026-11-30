import type { Facing } from '../app/settings';
import { log } from '../app/logger';

export interface CameraRequest {
  facing: Facing;
  deviceId: string | null;
}

/**
 * Owns the <video> element and the MediaStream. Old tracks are always stopped
 * before a new stream starts, so switching cameras never leaks a stream.
 */
export class Camera {
  readonly video: HTMLVideoElement;
  private stream: MediaStream | null = null;
  private generation = 0;
  private endedHandler: (() => void) | null = null;
  facing: Facing = 'user';

  constructor(parent: HTMLElement) {
    const v = document.createElement('video');
    // iOS Safari: without playsinline the video goes black / fullscreen.
    v.setAttribute('playsinline', '');
    v.setAttribute('muted', '');
    v.setAttribute('autoplay', '');
    v.playsInline = true;
    v.muted = true;
    v.autoplay = true;
    v.className = 'camera-video';
    v.setAttribute('aria-hidden', 'true');
    parent.append(v);
    this.video = v;
  }

  get active(): boolean {
    return this.stream !== null;
  }

  get width(): number {
    return this.video.videoWidth;
  }

  get height(): number {
    return this.video.videoHeight;
  }

  /** Called when the camera disappears (unplugged, revoked). */
  onEnded(fn: () => void): void {
    this.endedHandler = fn;
  }

  async start(req: CameraRequest): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw Object.assign(new Error('getUserMedia is not available'), {
        name: window.isSecureContext ? 'NotFoundError' : 'SecurityError',
      });
    }
    const gen = ++this.generation;
    this.stopTracks();
    const video: MediaTrackConstraints = req.deviceId
      ? { deviceId: { exact: req.deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
      : { facingMode: req.facing, width: { ideal: 1280 }, height: { ideal: 720 } };
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
    } catch (err) {
      const name = (err as { name?: string }).name;
      if (name !== 'OverconstrainedError' && name !== 'ConstraintNotSatisfiedError') throw err;
      log.info('camera constraints too strict, retrying with relaxed constraints');
      stream = await navigator.mediaDevices.getUserMedia({
        video: req.deviceId ? { deviceId: req.deviceId } : { facingMode: req.facing },
        audio: false,
      });
    }
    if (gen !== this.generation) {
      // A newer start() won the race (double click / fast switching).
      for (const t of stream.getTracks()) t.stop();
      return;
    }
    const track = stream.getVideoTracks()[0];
    const settings = track?.getSettings?.();
    this.facing =
      settings?.facingMode === 'environment'
        ? 'environment'
        : settings?.facingMode === 'user'
          ? 'user'
          : req.facing;
    await this.attach(stream, gen);
  }

  /** Uses an existing stream (synthetic camera in sim mode). */
  async startStream(stream: MediaStream): Promise<void> {
    const gen = ++this.generation;
    this.stopTracks();
    this.facing = 'user';
    await this.attach(stream, gen);
  }

  private async attach(stream: MediaStream, gen: number): Promise<void> {
    this.stream = stream;
    for (const t of stream.getVideoTracks()) {
      t.addEventListener('ended', () => {
        if (this.stream === stream) this.endedHandler?.();
      });
    }
    const v = this.video;
    v.srcObject = stream;
    if (v.readyState < HTMLMediaElement.HAVE_METADATA || v.videoWidth === 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          cleanup();
          reject(Object.assign(new Error('Camera did not deliver frames'), { name: 'NotReadableError' }));
        }, 12000);
        const ok = () => {
          if (v.videoWidth > 0) {
            cleanup();
            resolve();
          }
        };
        const cleanup = () => {
          window.clearTimeout(timer);
          v.removeEventListener('loadedmetadata', ok);
          v.removeEventListener('resize', ok);
          v.removeEventListener('loadeddata', ok);
        };
        v.addEventListener('loadedmetadata', ok);
        v.addEventListener('loadeddata', ok);
        v.addEventListener('resize', ok);
      });
    }
    if (gen !== this.generation) return;
    try {
      await v.play();
    } catch (err) {
      // Autoplay of a muted inline video is allowed everywhere; a rejection here
      // usually means the element was re-sourced by a newer start().
      if (gen === this.generation) throw err;
    }
  }

  private stopTracks(): void {
    if (this.stream) {
      for (const t of this.stream.getTracks()) t.stop();
    }
    this.stream = null;
    this.video.srcObject = null;
  }

  stop(): void {
    this.generation++;
    this.stopTracks();
  }

  destroy(): void {
    this.stop();
    this.endedHandler = null;
    this.video.remove();
  }
}
