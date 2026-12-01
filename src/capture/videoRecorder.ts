export const MAX_RECORD_MS = 30_000;

const CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4',
];

/** First supported recording type, or null when recording is unavailable. */
export function pickMimeType(): string | null {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof HTMLCanvasElement.prototype.captureStream !== 'function'
  ) {
    return null;
  }
  for (const t of CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(t)) return t;
    } catch {
      // keep looking
    }
  }
  return null;
}

export function extensionFor(mime: string): string {
  return mime.startsWith('video/mp4') ? 'mp4' : 'webm';
}

/**
 * Records the stage canvas (30 fps) plus the synthesized audio. Stops by
 * itself after 30 s. The canvas element is never replaced on resize, so
 * rotating the device while recording is safe.
 */
export class VideoRecorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private timer = 0;
  private startedAt = 0;
  private stream: MediaStream | null = null;
  readonly mime: string | null = pickMimeType();

  get supported(): boolean {
    return this.mime !== null;
  }

  get recording(): boolean {
    return this.rec !== null && this.rec.state === 'recording';
  }

  /** True from start() until the finished file has been handed over (stopping is asynchronous). */
  get busy(): boolean {
    return this.rec !== null;
  }

  elapsed(now = performance.now()): number {
    return this.recording ? now - this.startedAt : 0;
  }

  /**
   * @param onStop receives the finished video (and whether the 30 s cap ended it)
   */
  start(
    canvas: HTMLCanvasElement,
    audio: MediaStream | null,
    onStop: (blob: Blob | null, capped: boolean) => void,
  ): boolean {
    if (!this.mime || this.rec) return false;
    try {
      const video = canvas.captureStream(30);
      const tracks = [...video.getVideoTracks(), ...(audio?.getAudioTracks() ?? [])];
      this.stream = new MediaStream(tracks);
      this.rec = new MediaRecorder(this.stream, { mimeType: this.mime, videoBitsPerSecond: 5_000_000 });
    } catch {
      this.cleanup();
      return false;
    }
    this.chunks = [];
    let capped = false;
    let finished = false;
    const rec = this.rec;
    // An error is followed by a stop event: hand over exactly once.
    const finish = (blob: Blob | null) => {
      if (finished) return;
      finished = true;
      this.cleanup();
      onStop(blob, capped);
    };
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    rec.onstop = () =>
      finish(this.chunks.length > 0 ? new Blob(this.chunks, { type: this.mime ?? 'video/webm' }) : null);
    rec.onerror = () => finish(null);
    rec.start(1000);
    this.startedAt = performance.now();
    this.timer = window.setTimeout(() => {
      capped = true;
      this.stop();
    }, MAX_RECORD_MS);
    return true;
  }

  stop(): void {
    window.clearTimeout(this.timer);
    if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
  }

  private cleanup(): void {
    window.clearTimeout(this.timer);
    // Only the video track belongs to us; the audio track is shared with the audio engine.
    this.stream?.getVideoTracks().forEach((t) => t.stop());
    this.stream = null;
    this.rec = null;
  }

  destroy(): void {
    if (this.rec) {
      this.rec.onstop = null;
      this.rec.ondataavailable = null;
      if (this.rec.state !== 'inactive') this.rec.stop();
    }
    this.cleanup();
  }
}
