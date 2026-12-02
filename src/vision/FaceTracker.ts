import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { log } from '../app/logger';
import { createTask, type WasmFileset } from './modelLoader';

export interface FaceResult {
  present: boolean;
  /** Blendshape 0..1 */
  jawOpen: number;
  /** Mouth centre (between landmarks 13 and 14) in normalized raw-video coordinates. */
  mouth: { x: number; y: number } | null;
  /** Iris centres (landmarks 468 and 473) in normalized raw-video coordinates. */
  eyes: [{ x: number; y: number }, { x: number; y: number }] | null;
  /** Iris radius as a fraction of the video height. */
  irisR: number;
  /** Eye closure: mean of the eyeBlinkLeft / eyeBlinkRight blendshapes (0 open … 1 closed). */
  blink: number;
  /** Per eye (eyeBlinkLeft / eyeBlinkRight): a wink closes only one. */
  blinkL: number;
  blinkR: number;
}

/**
 * FaceLandmarker with blendshapes: the mouth for Katon, the irises and eye
 * closure for the Sharingan. Loaded in the background after the app starts so
 * it never delays the first frame; the engine runs it at a low rate.
 */
export class FaceTracker {
  private lastTs = -Infinity;
  lastMs = 0;

  private constructor(
    private readonly lm: FaceLandmarker,
    readonly delegate: 'GPU' | 'CPU',
  ) {}

  static async create(fileset: WasmFileset, model: Uint8Array): Promise<FaceTracker> {
    const make = (delegate: 'GPU' | 'CPU') =>
      createTask(() =>
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetBuffer: model, delegate },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: false,
          minFaceDetectionConfidence: 0.5,
          minFacePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        }),
      );
    try {
      return new FaceTracker(await make('GPU'), 'GPU');
    } catch (err) {
      log.info('face landmarker: GPU delegate unavailable, using CPU', err);
      return new FaceTracker(await make('CPU'), 'CPU');
    }
  }

  detect(video: HTMLVideoElement, ts: number): FaceResult | null {
    if (ts <= this.lastTs) return null;
    this.lastTs = ts;
    const t0 = performance.now();
    const r = this.lm.detectForVideo(video, ts);
    this.lastMs = performance.now() - t0;
    const face = r.faceLandmarks[0];
    if (!face || face.length < 15)
      return {
        present: false,
        jawOpen: 0,
        mouth: null,
        eyes: null,
        irisR: 0,
        blink: 0,
        blinkL: 0,
        blinkR: 0,
      };
    const shapes = r.faceBlendshapes[0]?.categories ?? [];
    const score = (name: string) => shapes.find((c) => c.categoryName === name)?.score ?? 0;
    const a = face[13]!;
    const b = face[14]!;
    let eyes: FaceResult['eyes'] = null;
    let irisR = 0;
    if (face.length >= 478) {
      const aspect =
        video.videoWidth > 0 && video.videoHeight > 0 ? video.videoWidth / video.videoHeight : 16 / 9;
      const radius = (c: number, e: number) =>
        Math.hypot((face[e]!.x - face[c]!.x) * aspect, face[e]!.y - face[c]!.y);
      eyes = [
        { x: face[468]!.x, y: face[468]!.y },
        { x: face[473]!.x, y: face[473]!.y },
      ];
      irisR = (radius(468, 469) + radius(473, 474)) / 2;
    }
    return {
      present: true,
      jawOpen: score('jawOpen'),
      mouth: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      eyes,
      irisR,
      blink: (score('eyeBlinkLeft') + score('eyeBlinkRight')) / 2,
      blinkL: score('eyeBlinkLeft'),
      blinkR: score('eyeBlinkRight'),
    };
  }

  close(): void {
    try {
      this.lm.close();
    } catch {
      // already closed
    }
  }
}
