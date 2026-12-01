import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { captureName } from '../../src/capture/photo';
import { MAX_RECORD_MS, VideoRecorder, extensionFor } from '../../src/capture/videoRecorder';

describe('photo', () => {
  it('names files ninjutsu-YYYYMMDD-HHMMSS in local time', () => {
    expect(captureName(new Date(2026, 0, 5, 7, 8, 9))).toBe('ninjutsu-20260105-070809');
    expect(captureName(new Date(2026, 11, 31, 23, 59, 59))).toBe('ninjutsu-20261231-235959');
  });
});

/** Minimal MediaRecorder stand-in: stop() fires `stop` asynchronously, like the real one. */
class FakeRecorder {
  static supported = new Set(['video/webm;codecs=vp8,opus', 'video/webm']);
  static isTypeSupported(t: string) {
    return FakeRecorder.supported.has(t);
  }
  static last: FakeRecorder | null = null;
  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(
    readonly stream: unknown,
    readonly opts: { mimeType: string },
  ) {
    FakeRecorder.last = this;
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['x'.repeat(100)]) });
    queueMicrotask(() => this.onstop?.());
  }
  fail() {
    this.state = 'inactive';
    this.onerror?.();
    queueMicrotask(() => this.onstop?.());
  }
}

const track = () => ({ stop: vi.fn() });

describe('video recorder', () => {
  let videoTrack: ReturnType<typeof track>;
  let canvas: HTMLCanvasElement;

  beforeEach(() => {
    vi.useFakeTimers();
    videoTrack = track();
    class FakeCanvas {
      captureStream() {
        return { getVideoTracks: () => [videoTrack], getAudioTracks: () => [] };
      }
    }
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    vi.stubGlobal('HTMLCanvasElement', FakeCanvas);
    vi.stubGlobal(
      'MediaStream',
      class {
        constructor(readonly tracks: unknown[]) {}
        getVideoTracks() {
          return this.tracks.filter((t) => t === videoTrack);
        }
      },
    );
    canvas = new FakeCanvas() as unknown as HTMLCanvasElement;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('picks the first supported type, with the matching extension', () => {
    const r = new VideoRecorder();
    expect(r.mime).toBe('video/webm;codecs=vp8,opus');
    expect(extensionFor('video/mp4;codecs=avc1')).toBe('mp4');
    expect(extensionFor('video/webm')).toBe('webm');
  });

  it('is unsupported without MediaRecorder', () => {
    vi.stubGlobal('MediaRecorder', undefined);
    expect(new VideoRecorder().supported).toBe(false);
  });

  it('stops by itself after 30 s and reports the cap', async () => {
    const r = new VideoRecorder();
    const done = vi.fn();
    expect(r.start(canvas, null, done)).toBe(true);
    expect(r.recording).toBe(true);
    vi.advanceTimersByTime(MAX_RECORD_MS - 1);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    await Promise.resolve();
    expect(done).toHaveBeenCalledTimes(1);
    const [blob, capped] = done.mock.calls[0]!;
    expect(blob).toBeInstanceOf(Blob);
    expect(capped).toBe(true);
    expect(videoTrack.stop).toHaveBeenCalled();
    expect(r.busy).toBe(false);
  });

  it('cannot start twice while the previous file is still being finished', async () => {
    const r = new VideoRecorder();
    const done = vi.fn();
    r.start(canvas, null, done);
    r.stop();
    // stop() is asynchronous: the recorder stays busy until the file is handed over.
    expect(r.recording).toBe(false);
    expect(r.busy).toBe(true);
    expect(r.start(canvas, null, vi.fn())).toBe(false);
    await Promise.resolve();
    expect(done).toHaveBeenCalledWith(expect.any(Blob), false);
    expect(r.start(canvas, null, vi.fn())).toBe(true);
  });

  it('an error hands over exactly once', async () => {
    const r = new VideoRecorder();
    const done = vi.fn();
    r.start(canvas, null, done);
    FakeRecorder.last!.fail();
    await Promise.resolve();
    await Promise.resolve();
    expect(done).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith(null, false);
  });
});
